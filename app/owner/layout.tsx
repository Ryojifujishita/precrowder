import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getAuthedUser } from '@/lib/supabase/server.ts';
import { logoutAction } from '@/app/(auth)/actions.ts';

/**
 * 実行者ダッシュボード配下（/owner/*）の認証保護。
 *
 * ★ 認可の最終判断はここ（Server Component）で行う。middleware.ts は
 *   セッションリフレッシュのみを担当する（docs/phase1a/architecture.md への追記予定）。
 * ★ 案件個別の所有者チェック（自分の案件かどうか）は各ページ側で別途行う。
 */
export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthedUser();
  if (!user) redirect('/login');

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <Link href="/owner/me" className="tiny muted">{user.email}</Link>
        <form action={logoutAction}>
          <button className="btn ghost sm" type="submit">ログアウト</button>
        </form>
      </div>
      {children}
    </>
  );
}
