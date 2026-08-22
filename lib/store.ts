import type {
  AbuseReport, Impression, Interest, InterestKind, NotificationDelivery, OperationEventType,
  OperationLog, PageView, Project, ProjectChange, QualityCheckRecord, SourceClass, Surface,
} from './types.ts';
import { PROJECTS, VIEWS, INTERESTS, DELIVERIES } from './data.ts';
import { runQualityCheck } from './quality.ts';

/**
 * 開発用の可変ストアと、登録まわりの操作。
 *
 * Supabase を接続したら、下の関数の中身を
 * docs/phase1a/architecture.md §4 のサーバー処理に置き換える。
 * 呼び出し側（画面・Server Action）を変えずに済むよう、境界をここに置く。
 *
 * ★ ここに書いた判定ロジックは lib/*.test.ts で検証している。
 *   仕様を変えるときはテストも直すこと。
 */

export interface Store {
  projects: Project[];
  interests: Interest[];
  deliveries: NotificationDelivery[];
  views: PageView[];
  /** H8 のA/B割当。訪問者単位で固定する */
  ab: Map<string, 'show' | 'hide'>;
  changes: ProjectChange[];
  reports: AbuseReport[];
  qualityChecks: QualityCheckRecord[];
  impressions: Impression[];
  operationLogs: OperationLog[];
}

export function createStore(): Store {
  return {
    projects: structuredClone(PROJECTS),
    interests: structuredClone(INTERESTS),
    deliveries: structuredClone(DELIVERIES),
    views: structuredClone(VIEWS),
    ab: new Map(),
    changes: [],
    reports: [],
    qualityChecks: [],
    impressions: [],
    operationLogs: [],
  };
}

/** 開発サーバー内で共有する。本番では Supabase に置き換わる */
const g = globalThis as unknown as { __prelaunchStore?: Store };
export function getStore(): Store {
  if (!g.__prelaunchStore) g.__prelaunchStore = createStore();
  return g.__prelaunchStore;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

let counter = 0;
function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

/* ------------------------------------------------------------------ */
/* 支援意向・気になるの登録                                            */
/* ------------------------------------------------------------------ */

export type RegisterError =
  | 'reward_required'
  | 'duplicate'
  | 'invalid_email'
  | 'consent_required'
  | 'project_not_listed';

export interface RegisterInput {
  projectId: string;
  kind: InterestKind;
  rewardId: string | null;
  email: string;
  consentProjectNotify: boolean;
  consentCategoryNotify: boolean;
  sourceClass: SourceClass;
  /** 必須同意4項目にすべてチェックが入ったか */
  acknowledged: boolean;
}

export type RegisterResult =
  | { ok: true; interest: Interest }
  | { ok: false; error: RegisterError };

export function register(store: Store, input: RegisterInput): RegisterResult {
  const p = store.projects.find((x) => x.id === input.projectId);
  if (!p || p.status !== 'listed') return { ok: false, error: 'project_not_listed' };

  // 支援意向登録はリターン必須（docs/project-page-spec.md §3）
  if (input.kind === 'intent' && !input.rewardId) return { ok: false, error: 'reward_required' };
  if (!input.acknowledged || !input.consentProjectNotify) return { ok: false, error: 'consent_required' };

  const emailNorm = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) return { ok: false, error: 'invalid_email' };

  // 認証済みメールアドレス単位で1プロジェクト1登録。
  // 取消済みは対象外にする（取消後は再登録できる）。
  const dup = store.interests.find(
    (i) => i.projectId === input.projectId && i.emailNorm === emailNorm && !i.cancelledAt,
  );
  if (dup) return { ok: false, error: 'duplicate' };

  const now = new Date().toISOString();
  const interest: Interest = {
    id: newId('i'),
    projectId: input.projectId,
    kind: input.kind,
    rewardId: input.kind === 'intent' ? input.rewardId : null,
    email: input.email.trim(),
    emailNorm,
    manageToken: newId('mt'),
    verifiedAt: null,
    consentProjectNotify: input.consentProjectNotify,
    consentCategoryNotify: input.consentCategoryNotify,
    sourceClass: input.sourceClass,
    excludedAt: null,
    excludedReason: null,
    cancelledAt: null,
    createdAt: now,
  };

  // 作成者・関係者として申告されたアドレスは集計から除く。
  // 隠すのではなく、件数をレポートに出す（docs/project-page-spec.md §7.3）。
  if (p.insiderEmails.map(normalizeEmail).includes(emailNorm)) {
    interest.excludedAt = now;
    interest.excludedReason = 'declared_insider';
  }

  store.interests.push(interest);
  return { ok: true, interest };
}

/** メール認証。これを経て初めて集計に入る */
export function verify(store: Store, manageToken: string): Interest | null {
  const it = store.interests.find((i) => i.manageToken === manageToken);
  if (!it) return null;
  if (!it.verifiedAt) {
    it.verifiedAt = new Date().toISOString();
    if (!store.deliveries.some((d) => d.interestId === it.id)) {
      store.deliveries.push({
        interestId: it.id, projectId: it.projectId, transitionToken: newId('tt'),
        reconfirmSentAt: null, reconfirmRespondedAt: null, unsubscribedAt: null,
        notifySentAt: null, notifyOpenedAt: null, cfTransitionAt: null,
        selfReportedAt: null, verifiedBackingAt: null, verifiedBackingAmount: null,
      });
    }
  }
  return it;
}

export function cancel(store: Store, manageToken: string): boolean {
  const it = store.interests.find((i) => i.manageToken === manageToken);
  if (!it || it.cancelledAt) return false;
  it.cancelledAt = new Date().toISOString();
  return true;
}

export function changeReward(store: Store, manageToken: string, rewardId: string): boolean {
  const it = store.interests.find((i) => i.manageToken === manageToken);
  if (!it || it.kind !== 'intent' || it.cancelledAt) return false;
  it.rewardId = rewardId;
  return true;
}

export function setConsent(
  store: Store, manageToken: string, key: 'consentProjectNotify' | 'consentCategoryNotify', value: boolean,
): boolean {
  const it = store.interests.find((i) => i.manageToken === manageToken);
  if (!it) return false;
  it[key] = value;
  return true;
}

/* ------------------------------------------------------------------ */
/* Phase 0B の通知                                                      */
/* ------------------------------------------------------------------ */

export function respondReconfirm(store: Store, manageToken: string, keep: boolean): boolean {
  const it = store.interests.find((i) => i.manageToken === manageToken);
  if (!it) return false;
  const d = store.deliveries.find((x) => x.interestId === it.id);
  if (!d) return false;
  const now = new Date().toISOString();
  if (keep) d.reconfirmRespondedAt = now;
  else d.unsubscribedAt = now;
  return true;
}

/**
 * CF遷移の記録。
 * ★ 2回目以降は上書きしない。人数と遷移率が指標であり、クリック数ではない
 *   （docs/metrics.md §2.1）。
 */
export function recordTransition(store: Store, transitionToken: string): { delivery: NotificationDelivery; first: boolean } | null {
  const d = store.deliveries.find((x) => x.transitionToken === transitionToken);
  if (!d) return null;
  if (d.cfTransitionAt) return { delivery: d, first: false };
  d.cfTransitionAt = new Date().toISOString();
  return { delivery: d, first: true };
}

/* ------------------------------------------------------------------ */
/* 閲覧・A/B                                                            */
/* ------------------------------------------------------------------ */

export function recordView(
  store: Store, projectId: string, visitorKey: string, sourceClass: SourceClass,
): void {
  const seen = store.views.some((v) => v.projectId === projectId && v.visitorKey === visitorKey);
  if (seen) return;
  store.views.push({
    projectId, visitorKey, occurredAt: new Date().toISOString(), sourceClass, isValid: true,
  });
}

/**
 * H8 のA/B割当（docs/project-page-spec.md §5.3）
 * ・協力モードの案件のみが対象。単体モードは常に hide
 * ・同一訪問者の表示条件は途中で変わらない
 */
export function abVariant(store: Store, projectId: string, visitorKey: string): 'show' | 'hide' {
  const p = store.projects.find((x) => x.id === projectId);
  if (!p || p.mode !== 'coop') return 'hide';
  const key = `${visitorKey}|${projectId}`;
  const existing = store.ab.get(key);
  if (existing) return existing;
  const v: 'show' | 'hide' = Math.random() < 0.5 ? 'show' : 'hide';
  store.ab.set(key, v);
  return v;
}

export function recordImpression(store: Store, projectId: string, surface: Surface, visitorKey = ''): void {
  store.impressions.push({ projectId, surface, visitorKey, occurredAt: new Date().toISOString() });
}

/* ------------------------------------------------------------------ */
/* 通報（docs/mvp.md §1.8）                                            */
/* ------------------------------------------------------------------ */

export interface SubmitReportInput {
  projectId: string;
  reason: string;
  detail: string;
  reporterEmail: string;
}

export function submitReport(store: Store, input: SubmitReportInput): AbuseReport | null {
  const p = store.projects.find((x) => x.id === input.projectId);
  if (!p) return null;
  const report: AbuseReport = {
    id: newId('rep'),
    projectId: input.projectId,
    reason: input.reason,
    detail: input.detail,
    reporterEmail: input.reporterEmail,
    reportedAt: new Date().toISOString(),
    resolvedAt: null,
    resolution: null,
  };
  store.reports.push(report);
  return report;
}

/* ------------------------------------------------------------------ */
/* 目標金額・リターンの変更履歴（docs/project-page-spec.md §6）         */
/* ------------------------------------------------------------------ */

/** 変更を記録する。値が同じなら何もしない。履歴は削除・上書きできない */
function logChange(store: Store, projectId: string, field: string, before: unknown, after: unknown): void {
  const b = String(before ?? '');
  const a = String(after ?? '');
  if (b === a) return;
  store.changes.push({ projectId, changedAt: new Date().toISOString(), field, before: b, after: a });
}

/**
 * 操作イベントを記録する。ProjectChange とは別に「何が起きたか」を追記する。
 * 呼び出し元（Server Action）で実装漏れが起きないよう、store.ts 内の各操作関数から呼ぶ。
 */
function logOperation(
  store: Store, projectId: string, actorId: string,
  eventType: OperationEventType, detail: Record<string, unknown> = {},
): void {
  store.operationLogs.push({
    id: newId('op'), projectId, actorId, eventType, detail, occurredAt: new Date().toISOString(),
  });
}

export interface EditProjectInput {
  title: string;
  catchcopy: string;
  categoryId: string;
  cfPlatform: string;
  plannedLaunch: string;
  goalAmount: number;
  mainImageAlt: string;
  videoUrl: string;
  mode: 'solo' | 'coop';
  story: Project['story'];
  rewards: Array<{ id: string; name: string; price: number; description: string; deliveryMonth: string; plannedQty: number | null }>;
  insiderEmails: string[];
}

/**
 * プロジェクトの編集。
 * ★ 目標金額とリターン価格・内容の変更は履歴に記録する。履歴は削除できない。
 * ★ 掲載中の案件を編集したら自動品質チェックを再実行する。
 *   違反した状態のまま掲載され続けないようにする。
 */
export function editProject(store: Store, projectId: string, input: EditProjectInput): Project | null {
  const p = store.projects.find((x) => x.id === projectId);
  if (!p) return null;

  logChange(store, projectId, '目標金額', p.goalAmount, input.goalAmount);
  for (const oldReward of p.rewards) {
    const newReward = input.rewards.find((r) => r.id === oldReward.id);
    if (!newReward) continue;
    logChange(store, projectId, `リターン価格（${oldReward.name}）`, oldReward.price, newReward.price);
    logChange(store, projectId, `リターン内容（${oldReward.name}）`, oldReward.description, newReward.description);
  }

  p.title = input.title;
  p.catchcopy = input.catchcopy;
  p.categoryId = input.categoryId;
  p.cfPlatform = input.cfPlatform;
  p.plannedLaunch = input.plannedLaunch;
  p.goalAmount = input.goalAmount;
  p.mainImageAlt = input.mainImageAlt;
  p.videoUrl = input.videoUrl;
  p.mode = input.mode;
  p.story = input.story;
  // フォームから外れた既存リターンは削除せずアーカイブする。
  // 完全に削除すると、そのリターンへ登録済みの支援意向（rewardId参照）が
  // rewardBreakdown 等から静かに欠落し、需要検証レポートのデータが失われるため。
  const keptIds = new Set(input.rewards.map((r) => r.id));
  const archivedExisting = p.rewards
    .filter((r) => !keptIds.has(r.id) && !r.archivedAt)
    .map((r) => ({ ...r, archivedAt: new Date().toISOString() }));
  p.rewards = [
    ...input.rewards.map((r, i) => ({ ...r, projectId, sortOrder: i, archivedAt: null })),
    ...archivedExisting,
  ];
  p.insiderEmails = input.insiderEmails;

  // 関係者として申告されたアドレスに一致する既存登録を除外する
  const normInsiders = input.insiderEmails.map(normalizeEmail);
  for (const it of store.interests) {
    if (it.projectId !== projectId || it.excludedAt) continue;
    if (normInsiders.includes(it.emailNorm)) {
      it.excludedAt = new Date().toISOString();
      it.excludedReason = 'declared_insider';
    }
  }

  // 掲載中の案件を編集したら再チェックする
  if (p.status === 'listed' || p.status === 'launched') {
    const result = runQualityCheck(p);
    store.qualityChecks.push({
      projectId, checkedAt: new Date().toISOString(), verdict: result.verdict,
      failedItems: result.failed.map((f) => f.label),
    });
    if (result.verdict !== 'pass') {
      p.status = 'needs_revision';
      p.listedAt = null;
      logOperation(store, projectId, p.ownerId, 'quality_check_failed', {
        failedItems: result.failed.map((f) => f.label), trigger: 'edit',
      });
    }
  }

  logOperation(store, projectId, p.ownerId, 'project_edited');
  return p;
}

export interface CreateProjectInput {
  ownerId: string;
  title: string;
  catchcopy: string;
  categoryId: string;
  cfPlatform: string;
  plannedLaunch: string;
  goalAmount: number;
  mainImageAlt: string;
  videoUrl: string;
  mode: 'solo' | 'coop';
  story: Project['story'];
  rewards: Array<{ name: string; price: number; description: string; deliveryMonth: string; plannedQty: number | null }>;
  agreeTerms: boolean;
  agreeNonbinding: boolean;
}

/**
 * プロジェクトの新規作成。
 * 作成直後は submitted 状態で、自動品質チェック（runCheckAndListIfPass）を経て掲載される。
 */
export function createProject(store: Store, input: CreateProjectInput): Project {
  const id = newId('p');
  const project: Project = {
    id,
    ownerId: input.ownerId,
    title: input.title,
    catchcopy: input.catchcopy,
    categoryId: input.categoryId,
    cfPlatform: input.cfPlatform,
    plannedLaunch: input.plannedLaunch,
    goalAmount: input.goalAmount,
    status: 'submitted',
    mode: input.mode,
    showGauge: false,
    mainImageAlt: input.mainImageAlt,
    videoUrl: input.videoUrl,
    cfUrl: '',
    story: input.story,
    rewards: input.rewards
      .filter((r) => r.name && r.price > 0)
      .map((r, i) => ({ id: `r${i + 1}`, projectId: id, ...r, sortOrder: i, archivedAt: null })),
    insiderEmails: [],
    agreeTerms: input.agreeTerms,
    agreeNonbinding: input.agreeNonbinding,
    createdAt: new Date().toISOString(),
    listedAt: null,
    launchedAt: null,
  };
  store.projects.push(project);
  logOperation(store, id, input.ownerId, 'project_created');
  return project;
}

/**
 * 自動品質チェックの実行と、掲載可否の反映（docs/mvp.md §3）
 * ★ pass なら自動公開する。人手確認を通常フローに含めない。
 */
export function runCheckAndListIfPass(store: Store, projectId: string): QualityCheckRecord | null {
  const p = store.projects.find((x) => x.id === projectId);
  if (!p) return null;
  const result = runQualityCheck(p);
  const record: QualityCheckRecord = {
    projectId, checkedAt: new Date().toISOString(), verdict: result.verdict,
    failedItems: result.failed.map((f) => f.label),
  };
  store.qualityChecks.push(record);
  if (result.verdict === 'pass') {
    p.status = 'listed';
    p.listedAt = new Date().toISOString();
    logOperation(store, projectId, p.ownerId, 'quality_check_passed');
    logOperation(store, projectId, p.ownerId, 'listed');
  } else {
    if (p.status === 'submitted') p.status = 'needs_revision';
    logOperation(store, projectId, p.ownerId, 'quality_check_failed', {
      failedItems: result.failed.map((f) => f.label),
    });
  }
  return record;
}
