import type { Project } from './types.ts';
import type { Store } from './store.ts';

/**
 * 関連案件の選定（docs/phase1a/architecture.md §4.4）
 *
 * ★ ライブストアを見る版。lib/data.ts の relatedProjects() は
 *   静的な PROJECTS のみを見るため、動的に作成された案件を拾えない。
 *   詳細ページ・完了ページはこちらを使う。
 *
 * ・単体モードでは空を返す
 * ・高度なレコメンドは作らない。同一カテゴリ・協力モード・掲載中の中から
 *   価格帯が近い順、同点は表示回数の少ない順
 */
export function relatedProjectsFrom(store: Store, projectId: string): Project[] {
  const p = store.projects.find((x) => x.id === projectId);
  if (!p || p.mode !== 'coop') return [];
  const basePrice = p.rewards[0]?.price ?? 0;

  return store.projects
    .filter((x) => x.id !== p.id && x.mode === 'coop' && x.status === 'listed' && x.categoryId === p.categoryId)
    .map((x) => ({
      project: x,
      priceDiff: Math.abs((x.rewards[0]?.price ?? 0) - basePrice),
      impressions: store.impressions.filter((i) => i.projectId === x.id).length,
    }))
    .sort((a, b) => a.priceDiff - b.priceDiff || a.impressions - b.impressions)
    .slice(0, 3)
    .map((x) => x.project);
}
