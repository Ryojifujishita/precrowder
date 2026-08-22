import Link from 'next/link';
import { getStore } from '@/lib/store.ts';
import { getAuthedUser, createServerClient } from '@/lib/supabase/server.ts';
import ProfileForm from './ProfileForm.tsx';

export const metadata = { title: 'マイページ' };

/**
 * マイページ：プロフィール編集（Supabase `profiles` テーブル）＋自分の案件一覧（モックストア）。
 * プロフィールと案件データが別ソースなのは、Auth のみ先行導入という設計判断による
 * （docs/phase1a/architecture.md への追記予定。lib/store.ts のコメント参照）。
 */
export default async function MyPage() {
  const user = await getAuthedUser();
  if (!user) return null; // app/owner/layout.tsx で既にガード済み

  const supabase = await createServerClient();
  const { data: profileRow } = await supabase
    .from('profiles')
    .select('display_name, contact_email, executor_type')
    .eq('id', user.id)
    .maybeSingle();

  const profile = {
    displayName: profileRow?.display_name ?? '',
    contactEmail: profileRow?.contact_email ?? user.email ?? '',
    executorType: (profileRow?.executor_type ?? null) as 'A' | 'B' | null,
  };

  const store = getStore();
  const myProjects = store.projects.filter((p) => p.ownerId === user.id);

  return (
    <>
      <h1>マイページ</h1>
      <p className="muted small">{user.email}</p>

      <h2>プロフィール</h2>
      <ProfileForm profile={profile} />

      <h2>自分のプロジェクト</h2>
      {myProjects.length === 0 ? (
        <p className="muted">まだプロジェクトがありません。</p>
      ) : (
        myProjects.map((p) => (
          <div className="card" key={p.id}>
            <p style={{ margin: 0 }}><strong>{p.title}</strong></p>
            <div className="row" style={{ marginTop: 8 }}>
              <Link className="btn sm" href={`/owner/${p.id}`}>ダッシュボード</Link>
              <Link className="btn sm ghost" href={`/owner/${p.id}/edit`}>編集</Link>
            </div>
          </div>
        ))
      )}

      <div className="row" style={{ marginTop: 14 }}>
        <Link className="btn" href="/owner/new">新規プロジェクト作成</Link>
        <Link className="btn ghost" href="/owner">実行者ダッシュボード一覧へ</Link>
      </div>
    </>
  );
}
