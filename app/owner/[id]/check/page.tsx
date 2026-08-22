import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore, runCheckAndListIfPass } from '@/lib/store.ts';
import { runQualityCheck } from '@/lib/quality.ts';

/**
 * 自動品質チェック結果（docs/mvp.md §3.6）
 *
 * ★ このチェックは、掲載内容の実現可能性・合法性・商品の品質・説明内容の
 *   真実性を審査するものではない。
 *
 * ★ ここで runCheckAndListIfPass を呼び、ストアの status / listedAt を実際に更新する。
 *   表示専用の runQualityCheck を呼ぶだけでは掲載扱いにならない
 *   （新着一覧は status === 'listed' でしか拾わないため）。
 */
export default async function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const p = store.projects.find((x) => x.id === id);
  if (!p) notFound();

  const record = runCheckAndListIfPass(store, id);
  // 表示用の内訳（項目ごとの ✓/✕）は runQualityCheck から取る。
  // ここでは判定を上書きしない。record.verdict が正であり、現在の p の状態と一致する。
  const detail = runQualityCheck(p);

  return (
    <>
      <h1>自動品質チェックの結果</h1>
      <p className="muted small">{p.title}</p>

      <p>
        <span className={`verdict ${record?.verdict === 'pass' ? 'pass' : 'rev'}`}>
          {record?.verdict === 'pass' ? 'pass ／ 掲載できます' : 'needs_revision ／ 修正が必要です'}
        </span>
      </p>

      <div className="notice">
        このチェックは、掲載内容の実現可能性・合法性・商品の品質・説明内容の真実性を審査するものではありません。
        荒らし、スパム、危険なリンク、本サービスを販売サイトと誤認させる表現などの排除に限られます。
      </div>

      <div style={{ margin: '15px 0' }}>
        {detail.items.map((item) => (
          <div className={`chk-item ${item.ok ? 'pass' : 'fail'}`} key={item.id}>
            <span className="m">{item.ok ? '✓' : '✕'}</span>
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {record?.verdict === 'pass' ? (
        <div className="row">
          <Link className="btn" href={`/p/${p.id}`}>公開されたページを見る</Link>
          <Link className="btn sec" href={`/owner/${p.id}`}>ダッシュボードへ</Link>
        </div>
      ) : (
        <>
          <div className="err">修正が必要な項目があります。上の ✕ の項目を直してから再申請してください。</div>
          <div className="row">
            <Link className="btn ghost" href={`/owner/${p.id}/edit`}>編集する</Link>
          </div>
        </>
      )}
    </>
  );
}
