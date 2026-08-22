import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import { toMarkdown, toPlainText, rewardsToCsv } from '@/lib/export.ts';

/**
 * 本番CFへの転記用出力（docs/project-page-spec.md §11）
 * ★ 各サービス専用の自動変換は行わない
 */
export default async function ExportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = getStore().projects.find((x) => x.id === id);
  if (!p) notFound();

  const md = toMarkdown(p);
  const txt = toPlainText(p);
  const csv = rewardsToCsv(p);

  return (
    <>
      <h1>本番CFへの転記用出力</h1>
      <p className="muted small">{p.title}</p>

      <div className="notice">
        各サービス専用の自動変換は行いません。本番ページへ人が転記しやすい形で出力します。
      </div>

      <h2>Markdown</h2>
      <pre className="out">{md}</pre>

      <h2>プレーンテキスト</h2>
      <pre className="out">{txt}</pre>

      <h2>リターン一覧（CSV）</h2>
      <pre className="out">{csv}</pre>

      <h2>画像</h2>
      <p className="small muted">
        現在は画像を扱っていません。本番では元解像度で一括ダウンロードできるようにします。
      </p>

      <div className="row">
        <Link className="btn ghost" href={`/owner/${p.id}`}>戻る</Link>
      </div>
    </>
  );
}
