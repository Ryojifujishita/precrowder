/**
 * RLS 手動確認の自動化版（docs/phase1a/rls.md §4.5 集計の定義）
 *
 * manual-rls-check.mjs は §4.3・§4.4・§4.6・§4.7 をカバーしているが、
 * §4.5 の #19（除外済みが intent_amount に含まれない）と
 * #22（cf_transition_24h の母数が「再確認に応答した人」）は
 * reward / notification_deliveries を伴う実データが必要なため未検証だった。
 * ここでその2点と #21・#23 を実データで確認する。
 *
 * 使い方: node scripts/manual-rls-check-metrics.mjs
 */

import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

function loadEnv(path = '.env.local') {
  try {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch { /* noop */ }
}
loadEnv();

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;

if (!URL_ || !ANON || !SECRET) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY が必要です。');
  process.exit(1);
}

const results = [];
function record(ok, label, detail) {
  results.push({ ok, label, detail });
  console.log(`  ${ok ? 'OK  ' : 'NG  '} ${label}${detail ? ` — ${detail}` : ''}`);
}

async function svc(path, opts = {}) {
  const res = await fetch(`${URL_}${path}`, {
    ...opts,
    headers: {
      apikey: SECRET, Authorization: `Bearer ${SECRET}`,
      'Content-Type': 'application/json', ...(opts.headers ?? {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch { /* noop */ }
  return { status: res.status, body };
}

async function asUser(accessToken, path, opts = {}) {
  const res = await fetch(`${URL_}${path}`, {
    ...opts,
    headers: {
      apikey: ANON, Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json', ...(opts.headers ?? {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch { /* noop */ }
  return { status: res.status, body };
}

async function createAuthUser(email, password) {
  const r = await svc('/auth/v1/admin/users', {
    method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (r.status >= 300) throw new Error(`ユーザー作成失敗 ${email}: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.id;
}
async function deleteAuthUser(id) { await svc(`/auth/v1/admin/users/${id}`, { method: 'DELETE' }); }

async function signIn(email, password) {
  const res = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (res.status >= 300) throw new Error(`サインイン失敗 ${email}: HTTP ${res.status} ${JSON.stringify(body)}`);
  return body.access_token;
}

const PASSWORD = `Test-${randomUUID()}!Aa1`;

async function main() {
  console.log(`接続先: ${URL_}\n`);
  console.log('=== 準備：実行者1名・案件1件（launched済み）・リターン1件 ===\n');

  const email = `rls-metrics-${Date.now()}@example.com`;
  const userId = await createAuthUser(email, PASSWORD);
  await svc('/rest/v1/profiles', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify([{ id: userId, display_name: 'RLS集計検証', contact_email: email, executor_type: 'A' }]),
  });

  const launchedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1時間前に公開

  const projRes = await svc('/rest/v1/projects', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      owner_id: userId, title: 'RLS集計検証用案件', catchcopy: '自動検証用',
      category_id: 'living', cf_platform: 'makuake', planned_launch: '2027-01',
      goal_amount: 100000, status: 'launched', mode: 'solo', launched_at: launchedAt,
    }),
  });
  if (projRes.status >= 300) throw new Error(`案件作成失敗: ${JSON.stringify(projRes.body)}`);
  const projectId = projRes.body[0].id;
  console.log(`  案件: ${projectId}（launched_at=${launchedAt}）`);

  const rewardRes = await svc('/rest/v1/rewards', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      project_id: projectId, name: 'テストリターン', price: 5000,
      description: 'テスト', delivery_month: '2027-04', sort_order: 1,
    }),
  });
  if (rewardRes.status >= 300) throw new Error(`リターン作成失敗: ${JSON.stringify(rewardRes.body)}`);
  const rewardId = rewardRes.body[0].id;

  // --- #19: 除外済みが intent_amount に含まれない -------------------------
  console.log('\n=== #19 除外済みが intent_amount に含まれないこと ===');
  const nowIso = new Date().toISOString();
  const mkIntent = (excluded) => ({
    project_id: projectId, kind: 'intent', reward_id: rewardId,
    email: `${randomUUID()}@example.com`, email_norm: `${randomUUID()}@example.com`,
    consent_project_notify: true, verified_at: nowIso,
    excluded_at: excluded ? nowIso : null, excluded_reason: excluded ? 'declared_insider' : null,
  });
  const counted = mkIntent(false);
  const excluded = mkIntent(true);
  const insInt = await svc('/rest/v1/interests', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify([counted, excluded]),
  });
  if (insInt.status >= 300) throw new Error(`意向登録作成失敗: ${JSON.stringify(insInt.body)}`);

  const tokenU = await signIn(email, PASSWORD);
  const metricsRes = await asUser(tokenU, '/rest/v1/rpc/project_metrics', {
    method: 'POST', body: JSON.stringify({ p_project: projectId }),
  });
  const m = Array.isArray(metricsRes.body) ? metricsRes.body[0] : metricsRes.body;
  record(metricsRes.status === 200 && !!m, '集計を取得できる（前提）', `HTTP ${metricsRes.status}`);
  if (m) {
    // リターン価格5000円 × 有効1件のみ = 5000。除外済みの1件は加算されないはず
    record(Number(m.intent_amount) === 5000, 'intent_amount が除外済みを含まず5000円', `実際: ${m.intent_amount}`);
    record(Number(m.excluded_count) === 1, 'excluded_count が1（除外済み1件を正しく計上）', `実際: ${m.excluded_count}`);
    record(Number(m.verified_intents) === 1, 'verified_intents は1（除外済みを含まない）', `実際: ${m.verified_intents}`);
  }

  // --- #21: intent_rate の分母が page_views.is_valid=true のユニーク数 ---
  console.log('\n=== #21 intent_rate の分母が有効ユニーク閲覧数 ===');
  const views = [1, 2, 3, 4].map((n) => ({
    project_id: projectId, visitor_key: `visitor-${n}-${randomUUID()}`,
    is_valid: n <= 4, source_class: 'search_other',
  }));
  // 無効閲覧を1件混ぜて、分母に入らないことを見る
  views.push({ project_id: projectId, visitor_key: `visitor-invalid-${randomUUID()}`, is_valid: false, source_class: 'search_other' });
  const insViews = await svc('/rest/v1/page_views', {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(views),
  });
  if (insViews.status >= 300) throw new Error(`閲覧記録作成失敗: ${JSON.stringify(insViews.body)}`);

  const metricsRes2 = await asUser(tokenU, '/rest/v1/rpc/project_metrics', {
    method: 'POST', body: JSON.stringify({ p_project: projectId }),
  });
  const m2 = Array.isArray(metricsRes2.body) ? metricsRes2.body[0] : metricsRes2.body;
  if (m2) {
    // 有効閲覧4件、verified_intents=1件 → intent_rate = round(1/4*100,1) = 25.0
    record(Number(m2.valid_views) === 4, 'valid_views が無効閲覧を含まず4', `実際: ${m2.valid_views}`);
    record(Number(m2.intent_rate) === 25, 'intent_rate が有効閲覧のみを分母に計算されている（25%）', `実際: ${m2.intent_rate}`);
  }

  // --- #23: 予測支援額を返す列が存在しない --------------------------------
  console.log('\n=== #23 予測支援額を返す列が存在しないこと ===');
  if (m2) {
    const cols = Object.keys(m2);
    const forbidden = cols.filter((c) => /predict|forecast|estimate|projected/i.test(c));
    record(forbidden.length === 0, '予測・推定系の列名が1つも無い', `列: ${cols.join(', ')}`);
  }

  // --- #22: cf_transition_24h の母数が「再確認に応答した人」 -------------
  console.log('\n=== #22 cf_transition_rate の母数が再確認応答者数であること ===');
  // 3件の意向登録に対して通知配信を作る。
  // うち2件が再確認に応答、その2件中1件だけがCF遷移（24時間以内）。
  const respondedTransitioned = mkIntent(false);
  const respondedNoTransition = mkIntent(false);
  const notResponded = mkIntent(false);
  const insInt2 = await svc('/rest/v1/interests', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify([respondedTransitioned, respondedNoTransition, notResponded]),
  });
  if (insInt2.status >= 300) throw new Error(`意向登録作成失敗(2): ${JSON.stringify(insInt2.body)}`);
  const [i1, i2, i3] = insInt2.body;

  const soon = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // launched_at + 30分（24h以内）
  const deliveries = [
    { interest_id: i1.id, project_id: projectId, reconfirm_sent_at: nowIso, reconfirm_responded_at: nowIso, cf_transition_at: soon },
    { interest_id: i2.id, project_id: projectId, reconfirm_sent_at: nowIso, reconfirm_responded_at: nowIso, cf_transition_at: null },
    { interest_id: i3.id, project_id: projectId, reconfirm_sent_at: nowIso, reconfirm_responded_at: null, cf_transition_at: soon },
  ];
  const insDel = await svc('/rest/v1/notification_deliveries', {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(deliveries),
  });
  if (insDel.status >= 300) throw new Error(`配信記録作成失敗: ${JSON.stringify(insDel.body)}`);

  const metricsRes3 = await asUser(tokenU, '/rest/v1/rpc/project_metrics', {
    method: 'POST', body: JSON.stringify({ p_project: projectId }),
  });
  const m3 = Array.isArray(metricsRes3.body) ? metricsRes3.body[0] : metricsRes3.body;
  if (m3) {
    // reconfirmed（母数）= 2（i1, i2が応答。i3は未応答なので母数に入らない）
    // cf_transition_24h = 1（i1のみ。i3はCF遷移ありだが未応答なので分子にも入らない）
    // cf_transition_rate = round(1/2*100,1) = 50.0
    record(Number(m3.reconfirmed) === 2, 'reconfirmed（母数）が再確認応答者2人', `実際: ${m3.reconfirmed}`);
    record(Number(m3.cf_transition_24h) === 1, 'cf_transition_24h が「応答かつ24h以内遷移」の1人のみ（未応答者の遷移は数えない）', `実際: ${m3.cf_transition_24h}`);
    record(Number(m3.cf_transition_rate) === 50, 'cf_transition_rate の母数が応答者数（50%）', `実際: ${m3.cf_transition_rate}`);
  }

  // ===================================================================
  console.log('\n=== 後片付け ===');
  await svc(`/rest/v1/notification_deliveries?project_id=eq.${projectId}`, { method: 'DELETE' });
  await svc(`/rest/v1/interests?project_id=eq.${projectId}`, { method: 'DELETE' });
  await svc(`/rest/v1/page_views?project_id=eq.${projectId}`, { method: 'DELETE' });
  await svc(`/rest/v1/rewards?project_id=eq.${projectId}`, { method: 'DELETE' });
  await svc(`/rest/v1/projects?id=eq.${projectId}`, { method: 'DELETE' });
  await svc(`/rest/v1/profiles?id=eq.${userId}`, { method: 'DELETE' });
  await deleteAuthUser(userId);
  console.log('  テストデータを削除しました。');

  summary();
}

function summary() {
  const ng = results.filter((r) => !r.ok);
  console.log(`\n${'='.repeat(56)}`);
  console.log(`合計 ${results.length} 件 / 失敗 ${ng.length} 件`);
  if (ng.length) {
    console.log('\n失敗した項目:');
    for (const r of ng) console.log(`  - ${r.label}${r.detail ? ` (${r.detail})` : ''}`);
  } else {
    console.log('rls.md §4.5（#19・#21・#22・#23）は実データですべて仕様どおりでした。');
  }
  if (ng.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('実行エラー:', e.message);
  process.exitCode = 1;
});
