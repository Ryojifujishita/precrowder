import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { getAuthedUser } from '@/lib/supabase/server.ts';

export const metadata: Metadata = {
  title: 'プレローンチ（仮）',
  description:
    'クラウドファンディングに申し込む前に、リターン別の支援意向を集めるプレローンチ基盤。',
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthedUser();

  return (
    <html lang="ja">
      <body>
        <div className="devbar">
          <b>開発版</b>
          <span>案件データはモックで動作しています。メールは送信されません。</span>
        </div>
        <nav className="topnav">
          <div className="inner">
            <Link href="/">新着一覧</Link>
            <Link href="/owner">実行者</Link>
            <Link href="/about">このサイトについて</Link>
            <Link href="/terms">利用規約</Link>
            <Link href="/privacy">プライバシーポリシー</Link>
            {user ? (
              <Link href="/owner/me">マイページ</Link>
            ) : (
              <Link href="/login">実行者ログイン</Link>
            )}
          </div>
        </nav>
        <div className="wrap">
          {children}
          <footer>
            <Link href="/about">このサイトについて</Link>
            <Link href="/terms">利用規約</Link>
            <Link href="/privacy">プライバシーポリシー</Link>
            <p style={{ marginTop: 10 }}>
              （サービス名・仮）／これは開発中の画面です。実際のサービスではありません。
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
