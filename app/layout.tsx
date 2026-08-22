import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'プレローンチ（仮）',
  description:
    'クラウドファンディングに申し込む前に、リターン別の支援意向を集めるプレローンチ基盤。',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <div className="devbar">
          <b>開発版</b>
          <span>モックデータで動作しています。メールは送信されません。</span>
        </div>
        <nav className="topnav">
          <div className="inner">
            <Link href="/">新着一覧</Link>
            <Link href="/owner">実行者</Link>
            <Link href="/about">このサイトについて</Link>
            <Link href="/terms">利用規約</Link>
            <Link href="/privacy">プライバシーポリシー</Link>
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
