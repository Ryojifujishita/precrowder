/**
 * RLS 手動確認の自動化版（docs/phase1a/rls.md §4.3〜§4.7）
 *
 * SQLエディタでの set_config なりすましの代わりに、
 * Supabase Auth で実際にテストユーザーのセッションを発行し、
 * そのアクセストークンで PostgREST を叩くことで「実行者として」の挙動を確認する。
 *
 * ★ SUPABASE_SECRET_KEY を使う。値は一切ログに出さない。
 * ★ 作成したテストデータは最後に自分で削除する。
 *
 * 使い方: node scripts/manual-rls-check.mjs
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

// --- 汎用 fetch ラッパー。secret を絶対に出力しない --------------------
async function svc(path, opts = {}) {
  const res = await fetch(`${URL_}${path}`, {
    ...opts,
    headers: {
      apikey: SECRET,
      Authorization: `Bearer ${SECRET}`,
      'Content-Type': 'application/json',
      ...(opts.headers ?? {}),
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
      apikey: ANON,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(opts.headers ?? {}),
    },
  });
  let body = null;
  try { body = await res.json(); } catch { /* noop */ }
  return { status: res.status, body };
}

async function createAuthUser(email, password) {
  const r = await svc('/auth/v1/admin/users', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (r.status >= 300) throw new Error(`ユーザー作成失敗 ${email}: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.id;
}

async function deleteAuthUser(id) {
  await svc(`/auth/v1/admin/users/${id}`, { method: 'DELETE' });
}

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
  console.log('=== 準備：テストユーザー2名・案件2件・登録3件を作成 ===\n');

  const emailX = `rls-check-x-${Date.now()}@example.com`;
  const emailY = `rls-check-y-${Date.now()}@example.com`;
  const userX = await createAuthUser(emailX, PASSWORD);
  const userY = await createAuthUser(emailY, PASSWORD);
  console.log(`  実行者X: ${userX}`);
  console.log(`  実行者Y: ${userY}`);

  await svc('/rest/v1/profiles', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify([
      { id: userX, display_name: 'RLS検証X', contact_email: emailX, executor_type: 'A' },
      { id: userY, display_name: 'RLS検証Y', contact_email: emailY, executor_type: 'B' },
    ]),
  });

  const projA = await svc('/rest/v1/projects', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      owner_id: userX, title: 'RLS検証用案件A', catchcopy: '自動検証用',
      category_id: 'living', cf_platform: 'makuake', planned_launch: '2027-01',
      goal_amount: 500000, status: 'listed', mode: 'solo',
    }),
  });
  if (projA.status >= 300) throw new Error(`案件A作成失敗: ${JSON.stringify(projA.body)}`);
  const projectAId = projA.body[0].id;
  console.log(`  案件A: ${projectAId}（所有者X）`);

  // 支援意向登録3件：認証済み1・未認証1・取消済み1
  // ★ PostgREST の一括INSERTは全行のキー集合が一致していないと PGRST102 になる。
  //   verified_at の有無で行ごとにキー数が変わらないよう、全行に同じキーを持たせる。
  const nowIso = new Date().toISOString();
  const mkInterest = (verified) => {
    const email = `${randomUUID()}@example.com`;
    return {
      project_id: projectAId, kind: 'watch',
      email, email_norm: email,
      consent_project_notify: true,
      verified_at: verified ? nowIso : null,
    };
  };
  const i1 = mkInterest(true);
  const i2 = mkInterest(false);
  const i3 = mkInterest(true);

  const insertedInterests = await svc('/rest/v1/interests', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify([i1, i2, i3]),
  });
  if (insertedInterests.status >= 300) throw new Error(`登録作成失敗: ${JSON.stringify(insertedInterests.body)}`);
  const rowToCancel = insertedInterests.body[2];
  await svc(`/rest/v1/interests?id=eq.${rowToCancel.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ cancelled_at: new Date().toISOString() }),
  });
  console.log(`  登録3件作成（認証済み1・未認証1・取消済み1）\n`);

  const tokenX = await signIn(emailX, PASSWORD);
  const tokenY = await signIn(emailY, PASSWORD);

  // ===================================================================
  console.log('=== §4.3 他人の案件の集計を見られないこと ===');
  const asY = await asUser(tokenY, '/rest/v1/rpc/project_metrics', {
    method: 'POST',
    body: JSON.stringify({ p_project: projectAId }),
  });
  record(asY.status !== 200, 'YがAの集計を取得できない', `HTTP ${asY.status} ${asY.body?.message ?? ''}`);

  // ===================================================================
  console.log('\n=== §4.4 自分の案件の集計は見られること ===');
  const asX = await asUser(tokenX, '/rest/v1/rpc/project_metrics', {
    method: 'POST',
    body: JSON.stringify({ p_project: projectAId }),
  });
  const row = Array.isArray(asX.body) ? asX.body[0] : asX.body;
  record(asX.status === 200 && !!row, 'Xは自分の案件の集計を取得できる', `HTTP ${asX.status}`);
  if (row) {
    // テストデータは reward 無しの kind='watch' のみで作っている（intent は reward_id NOT NULL 制約があるため）。
    // 3件中：認証済み1・未認証1・取消済み1 → watch_count は1のはず
    record(row.watch_count === 1, 'watch_count が1（未認証・取消を除く）', `実際: ${row.watch_count}`);
    record(row.verified_intents === 0, 'verified_intents は0（intent種別を作っていないため）', `実際: ${row.verified_intents}`);
    record(!('email' in row), '戻り値に email 列が含まれない', `列: ${Object.keys(row).join(', ')}`);
  }

  // ===================================================================
  console.log('\n=== §4.6 変更履歴が消せないこと ===');
  const change = await svc('/rest/v1/project_changes', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ project_id: projectAId, field: 'goal_amount', before_value: '500000', after_value: '600000' }),
  });
  const changeId = change.body?.[0]?.id;
  record(change.status === 201 && !!changeId, '変更履歴を追加できる（前提）', `HTTP ${change.status}`);

  if (changeId) {
    const upd = await svc(`/rest/v1/project_changes?id=eq.${changeId}`, {
      method: 'PATCH', body: JSON.stringify({ after_value: '999999' }),
    });
    record(upd.status >= 400, '変更履歴のUPDATEが拒否される', `HTTP ${upd.status} ${upd.body?.message ?? ''}`);

    const del = await svc(`/rest/v1/project_changes?id=eq.${changeId}`, { method: 'DELETE' });
    record(del.status >= 400, '変更履歴のDELETEが拒否される', `HTTP ${del.status} ${del.body?.message ?? ''}`);
  }

  // ===================================================================
  console.log('\n=== §4.7 重複登録が防げること ===');
  const dupEmail = `${randomUUID()}@example.com`;
  const first = await svc('/rest/v1/interests', {
    method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ project_id: projectAId, kind: 'watch', email: dupEmail, email_norm: dupEmail, consent_project_notify: true }),
  });
  const firstId = first.body?.[0]?.id;
  record(first.status === 201, '1件目の登録に成功する（前提）', `HTTP ${first.status}`);

  const second = await svc('/rest/v1/interests', {
    method: 'POST',
    body: JSON.stringify({ project_id: projectAId, kind: 'watch', email: dupEmail, email_norm: dupEmail, consent_project_notify: true }),
  });
  record(second.status === 409, '同一メールの2件目が一意制約で拒否される', `HTTP ${second.status} ${second.body?.message ?? ''}`);

  if (firstId) {
    await svc(`/rest/v1/interests?id=eq.${firstId}`, {
      method: 'PATCH', body: JSON.stringify({ cancelled_at: new Date().toISOString() }),
    });
    const third = await svc('/rest/v1/interests', {
      method: 'POST',
      body: JSON.stringify({ project_id: projectAId, kind: 'watch', email: dupEmail, email_norm: dupEmail, consent_project_notify: true }),
    });
    record(third.status === 201, '取消後は同じメールで再登録できる', `HTTP ${third.status}`);
  }

  // ===================================================================
  console.log('\n=== 後片付け ===');
  await svc(`/rest/v1/interests?project_id=eq.${projectAId}`, { method: 'DELETE' });
  await svc(`/rest/v1/project_changes?project_id=eq.${projectAId}`, { method: 'DELETE' });
  await svc(`/rest/v1/projects?id=eq.${projectAId}`, { method: 'DELETE' });
  await svc(`/rest/v1/profiles?id=in.(${userX},${userY})`, { method: 'DELETE' });
  await deleteAuthUser(userX);
  await deleteAuthUser(userY);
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
    console.log('rls.md §4.3・§4.4・§4.6・§4.7 は自動確認できる範囲ですべて通りました。');
  }
  if (ng.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error('実行エラー:', e.message);
  process.exitCode = 1;
});
