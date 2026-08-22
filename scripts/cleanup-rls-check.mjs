import { readFileSync } from 'node:fs';
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' };

async function j(path, opts = {}) {
  const res = await fetch(`${URL_}${path}`, { ...opts, headers: { ...H, ...(opts.headers ?? {}) } });
  let body = null;
  try { body = await res.json(); } catch { /* noop */ }
  return { status: res.status, body };
}

const projects = await j('/rest/v1/projects?title=eq.RLS検証用案件A&select=id,owner_id');
console.log('残存プロジェクト:', JSON.stringify(projects.body));

for (const p of projects.body ?? []) {
  await j(`/rest/v1/interests?project_id=eq.${p.id}`, { method: 'DELETE' });
  await j(`/rest/v1/project_changes?project_id=eq.${p.id}`, { method: 'DELETE' });
  await j(`/rest/v1/projects?id=eq.${p.id}`, { method: 'DELETE' });
}

const profiles = await j("/rest/v1/profiles?display_name=in.(RLS検証X,RLS検証Y)&select=id");
console.log('残存プロファイル:', JSON.stringify(profiles.body));
for (const pr of profiles.body ?? []) {
  await j(`/rest/v1/profiles?id=eq.${pr.id}`, { method: 'DELETE' });
  await j(`/auth/v1/admin/users/${pr.id}`, { method: 'DELETE' });
}

console.log('クリーンアップ完了');
