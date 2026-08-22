/**
 * Supabase の疎通確認と、RLS の自動検証。
 *
 * publishable key だけで確認できる範囲を自動化する。
 * 対応するのは docs/phase1a/rls.md §4.2「個票が漏れないこと」と §4.8「公開ページが見えること」。
 *
 * ★ §4.3〜§4.7 はログインした実行者や service_role が必要なため、
 *   SQLエディタで手動確認する。このスクリプトが通っても33項目が済んだことにはならない。
 *
 * 使い方: npm run check:supabase
 */

import { readFileSync } from 'node:fs';

function loadEnv(path = '.env.local') {
  try {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {
    /* .env.local が無くても環境変数が入っていれば動く */
  }
}
loadEnv();

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!URL_ || !KEY) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY が未設定です。');
  process.exit(1);
}

const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };

async function get(path) {
  const res = await fetch(`${URL_}${path}`, { headers: H });
  let body = null;
  try { body = await res.json(); } catch { /* 本文なし */ }
  return { status: res.status, body };
}

async function post(path, payload) {
  const res = await fetch(`${URL_}${path}`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(payload),
  });
  let body = null;
  try { body = await res.json(); } catch { /* 本文なし */ }
  return { status: res.status, body };
}

const results = [];
function record(ok, label, detail) {
  results.push({ ok, label, detail });
  console.log(`  ${ok ? 'OK  ' : 'NG  '} ${label}${detail ? ` — ${detail}` : ''}`);
}

/** ポリシーを作らないテーブル。anon からは1行も見えず、書き込みもできない */
const PRIVATE_TABLES = [
  'interests',
  'interest_judgements',
  'notification_deliveries',
  'page_views',
  'impressions',
  'related_clicks',
  'ab_assignments',
  'abuse_reports',
];

/** 公開読み取りが許可されるテーブル */
const PUBLIC_TABLES = [
  'projects', 'project_sections', 'project_media', 'project_tags', 'rewards', 'categories',
];

/** 書き込みが弾かれることを確認するための、最小限のダミー行 */
const WRITE_PROBES = {
  interests: { project_id: '00000000-0000-0000-0000-000000000000', kind: 'watch', email: 'x@example.com', email_norm: 'x@example.com' },
  page_views: { project_id: '00000000-0000-0000-0000-000000000000', visitor_key: 'probe' },
  impressions: { project_id: '00000000-0000-0000-0000-000000000000', surface: 'newest_list' },
  abuse_reports: { project_id: '00000000-0000-0000-0000-000000000000', reason: 'probe' },
  categories: { id: 'probe-should-fail', name_ja: '侵入テスト' },
  tags: { id: 'probe-should-fail', name_ja: '侵入テスト' },
  projects: { title: 'probe', catchcopy: 'probe', category_id: 'living', cf_platform: 'x', planned_launch: '2027-01', goal_amount: 1, owner_id: '00000000-0000-0000-0000-000000000000' },
};

/** RLS で弾かれたと言えるステータス */
function isBlocked(status) {
  return status === 401 || status === 403;
}

async function main() {
  console.log(`接続先: ${URL_}\n`);

  console.log('[1] 疎通');
  const health = await fetch(`${URL_}/auth/v1/health`, { headers: { apikey: KEY } });
  record(health.ok, 'Auth エンドポイントが応答する', `HTTP ${health.status}`);

  console.log('\n[2] スキーマ');
  const probe = await get('/rest/v1/projects?select=id&limit=1');
  if (probe.status === 404 && probe.body?.code === 'PGRST205') {
    console.log('  -- スキーマ未適用です。supabase/README.md の手順で 0001_init.sql を適用してください。');
    summary();
    process.exit(2);
  }
  record(probe.status === 200, 'projects テーブルが存在する', `HTTP ${probe.status}`);

  // categories の初期データが入っているか。
  // これが入っていれば「読める」ことの証拠になり、空テーブルとの取り違えを防げる。
  const cats = await get('/rest/v1/categories?select=id');
  const catCount = Array.isArray(cats.body) ? cats.body.length : 0;
  record(catCount >= 5, 'categories の初期データが読める', `${catCount}件`);

  console.log('\n[3] rls.md §4.2 個票が漏れないこと（anon の読み取り）');
  for (const t of PRIVATE_TABLES) {
    const r = await get(`/rest/v1/${t}?select=*&limit=1`);
    const leaked = r.status === 200 && Array.isArray(r.body) && r.body.length > 0;
    record(!leaked, `${t} から行が返らない`,
      r.status === 200 ? `HTTP 200 / ${Array.isArray(r.body) ? r.body.length : '?'}行` : `HTTP ${r.status}`);
  }
  console.log('  ※ テーブルが空のうちは「RLSが遮断した0行」と「データが無い0行」を');
  console.log('     区別できない。次の [4] で書き込みが弾かれることを確認する。');

  console.log('\n[4] RLS が実際に効いていること（anon の書き込みが弾かれる）');
  for (const [t, payload] of Object.entries(WRITE_PROBES)) {
    const r = await post(`/rest/v1/${t}`, payload);
    const blocked = isBlocked(r.status);
    record(blocked, `${t} へ anon で書き込めない`,
      blocked ? `HTTP ${r.status}` : `HTTP ${r.status} ${r.body?.message ?? ''}`);
  }

  console.log('\n[5] メールアドレスの露出');
  const em = await get('/rest/v1/interests?select=email&limit=1');
  const emailLeaked = em.status === 200 && Array.isArray(em.body) && em.body.length > 0;
  record(!emailLeaked, 'interests.email を明示指定しても取得できない', `HTTP ${em.status}`);

  console.log('\n[6] rls.md §4.8 公開ページが見えること');
  for (const t of PUBLIC_TABLES) {
    const r = await get(`/rest/v1/${t}?select=*&limit=1`);
    record(r.status === 200, `${t} を読める`, `HTTP ${r.status}`);
  }
  const draft = await get('/rest/v1/projects?select=id,status&status=eq.draft&limit=1');
  const draftLeaked = draft.status === 200 && Array.isArray(draft.body) && draft.body.length > 0;
  record(!draftLeaked, 'draft の案件が anon から見えない', `HTTP ${draft.status}`);

  console.log('\n[7] 集計関数が anon から呼べないこと');
  for (const fn of ['project_metrics', 'project_valid_views', 'project_reward_breakdown']) {
    const r = await post(`/rest/v1/rpc/${fn}`, { p_project: '00000000-0000-0000-0000-000000000000' });
    // 権限エラー、または「権限がありません」の例外が期待値。200 で結果が返ってはいけない
    const ok = r.status !== 200;
    record(ok, `${fn} が anon で実行できない`, `HTTP ${r.status} ${r.body?.message ?? ''}`);
  }

  summary();
}

function summary() {
  const ng = results.filter((r) => !r.ok);
  console.log(`\n${'='.repeat(56)}`);
  console.log(`合計 ${results.length} 件 / 失敗 ${ng.length} 件`);
  if (ng.length) {
    console.log('\n失敗した項目:');
    for (const r of ng) console.log(`  - ${r.label}${r.detail ? ` (${r.detail})` : ''}`);
    console.log('\n★ 個票の漏れや書き込みの通過がある場合、本番へ適用しないこと。docs/phase1a/rls.md §5 を参照。');
  } else {
    console.log('自動確認できる範囲はすべて通りました。');
  }
  console.log('\n注意: これは rls.md §4 の33項目のうち §4.2・§4.8 と、書き込み・関数の追加確認のみ。');
  console.log('      §4.3〜§4.7（所有者チェック・変更履歴・重複制約）は SQL エディタで手動確認する。');
  if (ng.length) process.exit(1);
}

main().catch((e) => {
  console.error('実行エラー:', e.message);
  process.exit(1);
});
