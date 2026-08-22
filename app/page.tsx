import Link from 'next/link';
import { getStore, recordImpression } from '@/lib/store.ts';
import { categoryName } from '@/lib/data.ts';
import { isCountableIntent, computeMetrics } from '@/lib/metrics.ts';
import { LISTING_OPPORTUNITY_NOTE, GAUGE_LABEL_SHORT } from '@/lib/copy.ts';
import { placeholderStyle, placeholderGlyph } from '@/lib/placeholder.ts';
import type { Category } from '@/lib/types.ts';
import { CATEGORIES } from '@/lib/data.ts';

/**
 * 新着一覧（docs/phase1a/screens.md §4.1）
 * ・掲載中の全案件を新着順に表示する。単体モードも協力モードも同じ扱い
 * ・ランキングを置かない（Phase 3）
 * ★ ライブストアを読む。動的に作成された案件も一覧に出るようにする
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  const store = getStore();

  const list = store.projects
    .filter((p) => p.status === 'listed' && (!c || p.categoryId === c))
    .sort((a, b) => String(b.listedAt ?? '').localeCompare(String(a.listedAt ?? '')));

  const usedCategoryIds = new Set(
    store.projects.filter((p) => p.status === 'listed').map((p) => p.categoryId),
  );
  const cats: Category[] = CATEGORIES.filter((cat) => usedCategoryIds.has(cat.id));

  for (const p of list) recordImpression(store, p.id, c ? 'category_list' : 'newest_list');

  return (
    <>
      <div className="hero">
        <h1>公開前のプロジェクトを、先に知る。</h1>
        <p className="small" style={{ margin: 0 }}>
          クラウドファンディングに申し込む前の段階で、どのリターンにどれだけ反応があるかを
          確かめているプロジェクトです。気になるものがあれば、公開されたときにお知らせを受け取れます。
          <strong>登録に購入義務はありません。</strong>
        </p>
      </div>

      <div className="badges" style={{ margin: '18px 0' }}>
        <Link href="/" className={`badge ${c ? '' : 'on'}`}>すべて</Link>
        {cats.map((cat) => (
          <Link key={cat.id} href={`/?c=${cat.id}`} className={`badge ${c === cat.id ? 'on' : ''}`}>
            {cat.nameJa}
          </Link>
        ))}
      </div>

      {list.length > 0 ? (
        <div className="grid">
          {list.map((p) => {
            const n = store.interests.filter((i) => i.projectId === p.id && isCountableIntent(i)).length;
            // showGauge な案件のみ意向額ベースの達成率を計算する（それ以外はDOMにも出さない）
            const intentRatio = p.showGauge
              ? computeMetrics(p, store.interests, store.views, store.deliveries).intentRatio
              : null;
            return (
              <Link key={p.id} href={`/p/${p.id}`} className="pcard">
                <div className="pcard-media">
                  <div className="ph" style={placeholderStyle(p.categoryId)}>
                    <span className="ph-glyph">{placeholderGlyph(p.categoryId)}</span>
                  </div>
                  {intentRatio !== null && (
                    <div className="pcard-progress">
                      <div className="lbl">
                        <span>{GAUGE_LABEL_SHORT}</span>
                        <span>{intentRatio}%</span>
                      </div>
                      <div className="bar"><span style={{ width: `${Math.min(intentRatio, 100)}%` }} /></div>
                    </div>
                  )}
                </div>
                <div className="pcard-b">
                  <p className="pcard-t">{p.title}</p>
                  <p className="tiny muted">
                    {categoryName(p.categoryId)}／{p.plannedLaunch}公開予定
                  </p>
                  <p className="tiny muted">支援意向 {n}人</p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <p style={{ margin: 0 }}>該当するプロジェクトがありません。</p>
        </div>
      )}

      <div className="notice" style={{ marginTop: 28 }}>
        <strong>掲載機会について</strong>
        <br />
        {LISTING_OPPORTUNITY_NOTE}
      </div>
    </>
  );
}
