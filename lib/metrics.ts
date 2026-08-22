import type {
  Interest, NotificationDelivery, PageView, Project, ProjectMetrics, SourceClass,
} from './types.ts';

/**
 * 集計の定義。
 * docs/metrics.md §4 / docs/phase1a/rls.md §4.5
 *
 * ここに予測支援額の計算を書かない。
 * 意向額に係数を掛けた推定値を返す関数を作らない（docs/concept.md §7）。
 */

/** 支援意向登録として数える条件：認証済み・除外なし・取消なし */
export function isCountableIntent(i: Interest): boolean {
  return i.kind === 'intent' && !!i.verifiedAt && !i.excludedAt && !i.cancelledAt;
}

/** 「気になる」として数える条件。支援意向登録に足さない */
export function isCountableWatch(i: Interest): boolean {
  return i.kind === 'watch' && !!i.verifiedAt && !i.excludedAt && !i.cancelledAt;
}

/** 有効ユニーク閲覧数。支援意向率の分母 */
export function countValidViews(views: PageView[], projectId: string): number {
  const keys = new Set<string>();
  for (const v of views) if (v.projectId === projectId && v.isValid) keys.add(v.visitorKey);
  return keys.size;
}

export function rate(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

/** 意向額：有効と判定された支援意向のリターン価格の単純合計 */
export function intentAmount(project: Project, interests: Interest[]): number {
  return interests
    .filter((i) => i.projectId === project.id && isCountableIntent(i))
    .reduce((sum, i) => {
      const r = project.rewards.find((x) => x.id === i.rewardId);
      return sum + (r ? r.price : 0);
    }, 0);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeMetrics(
  project: Project,
  interests: Interest[],
  views: PageView[],
  deliveries: NotificationDelivery[],
): ProjectMetrics {
  const own = interests.filter((i) => i.projectId === project.id);
  const intents = own.filter(isCountableIntent);
  const watches = own.filter(isCountableWatch);
  const validViews = countValidViews(views, project.id);
  const amount = intentAmount(project, interests);

  const intentIds = new Set(intents.map((i) => i.id));
  const own_d = deliveries.filter((d) => d.projectId === project.id && intentIds.has(d.interestId));

  // 母数は「公開直前の再確認に応答した人」だけ（docs/metrics.md §2.1）
  const reconfirmed = own_d.filter((d) => d.reconfirmRespondedAt).length;
  const cf24 = own_d.filter((d) => {
    if (!d.reconfirmRespondedAt || !d.cfTransitionAt || !project.launchedAt) return false;
    return new Date(d.cfTransitionAt).getTime() - new Date(project.launchedAt).getTime() <= DAY_MS;
  }).length;

  return {
    validViews,
    verifiedIntents: intents.length,
    intentRate: rate(intents.length, validViews),
    watchCount: watches.length,
    watchRate: rate(watches.length, validViews),
    intentAmount: amount,
    goalAmount: project.goalAmount,
    intentRatio: rate(amount, project.goalAmount),
    unverified: own.filter((i) => !i.verifiedAt && !i.cancelledAt).length,
    excluded: own.filter((i) => i.excludedAt).length,
    cancelled: own.filter((i) => i.cancelledAt).length,
    insiderDeclared: own.filter((i) => i.excludedReason === 'declared_insider').length,
    categoryConsent: intents.filter((i) => i.consentCategoryNotify).length,
    reconfirmed,
    reconfirmRate: rate(reconfirmed, intents.length),
    cfTransition24h: cf24,
    cfTransitionRate: rate(cf24, reconfirmed),
  };
}

export interface SourceRow {
  sourceClass: SourceClass;
  label: string;
  views: number;
  intents: number;
  rate: number;
}

const SOURCE_LABELS: Record<SourceClass, string> = {
  owner: '実行者自身の流入',
  shared_audience: '共有オーディエンス経由',
  search_other: '検索・その他',
};

export function sourceBreakdown(
  project: Project, interests: Interest[], views: PageView[],
): SourceRow[] {
  return (Object.keys(SOURCE_LABELS) as SourceClass[]).map((sc) => {
    const keys = new Set<string>();
    for (const v of views) {
      if (v.projectId === project.id && v.isValid && v.sourceClass === sc) keys.add(v.visitorKey);
    }
    const n = interests.filter(
      (i) => i.projectId === project.id && isCountableIntent(i) && i.sourceClass === sc,
    ).length;
    return { sourceClass: sc, label: SOURCE_LABELS[sc], views: keys.size, intents: n, rate: rate(n, keys.size) };
  });
}

export function rewardBreakdown(project: Project, interests: Interest[]) {
  return project.rewards
    .filter((r) => !r.archivedAt)
    .map((r) => ({
      reward: r,
      count: interests.filter(
        (i) => i.projectId === project.id && isCountableIntent(i) && i.rewardId === r.id,
      ).length,
    }));
}

/** 登録日時の分布（週ごと） */
export function signupDistribution(project: Project, interests: Interest[]) {
  const buckets = new Map<string, number>();
  for (const i of interests) {
    if (i.projectId !== project.id || !isCountableIntent(i)) continue;
    const d = new Date(i.createdAt);
    d.setDate(d.getDate() - d.getDay());
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return [...buckets.entries()].sort().map(([weekStart, count]) => ({ weekStart, count }));
}

export function formatYen(n: number): string {
  return Number(n || 0).toLocaleString('ja-JP');
}
