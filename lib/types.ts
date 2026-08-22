/**
 * ドメイン型。
 * docs/phase1a/schema.sql のテーブル定義に対応させる。
 */

export type ProjectStatus =
  | 'draft' | 'submitted' | 'needs_revision' | 'blocked'
  | 'listed' | 'launched' | 'closed';

/** 単体モード / 協力モード（docs/concept.md §6） */
export type ProjectMode = 'solo' | 'coop';

export type StoryKind = 'background' | 'progress' | 'schedule' | 'risks';

/** 気になる / 支援意向登録。必ず分けて集計する（docs/concept.md §7） */
export type InterestKind = 'watch' | 'intent';

export type SourceClass = 'owner' | 'shared_audience' | 'search_other';

export type ExcludeReason =
  | 'unverified' | 'duplicate_email' | 'duplicate_reward'
  | 'rate_limited' | 'bot' | 'owner_self' | 'declared_insider';

export type QualityVerdict = 'pass' | 'needs_revision' | 'blocked';

/** 関連案件の表示面。混ぜて集計しない（docs/validation-plan.md §3） */
export type Surface = 'newest_list' | 'completion_screen' | 'page_bottom' | 'category_list';

export interface Category {
  id: string;
  nameJa: string;
  sortOrder: number;
}

export interface Reward {
  id: string;
  projectId: string;
  name: string;
  price: number;
  description: string;
  /** 'YYYY年M月' */
  deliveryMonth: string;
  /** 予定数量。枠を確保するものではない（docs/project-page-spec.md §2） */
  plannedQty: number | null;
  sortOrder: number;
  archivedAt: string | null;
}

/**
 * ストーリー4セクション。各セクションの中身は RichContent（lib/richtext.ts）。
 * セクション構成・表示順は固定。セクション内部のみリッチテキストで編集できる。
 */
export type Story = Record<StoryKind, import('./richtext.ts').RichContent>;

export interface Project {
  id: string;
  ownerId: string;
  title: string;
  catchcopy: string;
  categoryId: string;
  cfPlatform: string;
  /** 'YYYY年M月' */
  plannedLaunch: string;
  goalAmount: number;
  status: ProjectStatus;
  mode: ProjectMode;
  /** 金額ベースの達成率ゲージ。既定は非公開（docs/project-page-spec.md §10） */
  showGauge: boolean;
  mainImageAlt: string;
  videoUrl: string;
  cfUrl: string;
  story: Story;
  rewards: Reward[];
  /** 関係者・テスト登録として申告されたアドレス。件数はレポートに出す */
  insiderEmails: string[];
  agreeTerms: boolean;
  agreeNonbinding: boolean;
  createdAt: string;
  listedAt: string | null;
  launchedAt: string | null;
}

export interface Interest {
  id: string;
  projectId: string;
  kind: InterestKind;
  rewardId: string | null;
  /** 実行者からは見えない。RLSで担保する（docs/phase1a/rls.md） */
  email: string;
  emailNorm: string;
  manageToken: string;
  verifiedAt: string | null;
  consentProjectNotify: boolean;
  consentCategoryNotify: boolean;
  sourceClass: SourceClass;
  excludedAt: string | null;
  excludedReason: ExcludeReason | null;
  cancelledAt: string | null;
  createdAt: string;
}

/** 計測の6段階（docs/metrics.md §1）。「実支援」は段階6にのみ使う */
export interface NotificationDelivery {
  interestId: string;
  projectId: string;
  transitionToken: string;
  /** 公開直前の再確認。応答した人数が北極星指標の母数 */
  reconfirmSentAt: string | null;
  reconfirmRespondedAt: string | null;
  unsubscribedAt: string | null;
  /** 段階1・2 */
  notifySentAt: string | null;
  notifyOpenedAt: string | null;
  /** 段階3：CF遷移。2回目以降は上書きしない */
  cfTransitionAt: string | null;
  /** 段階4：自己申告支援。実支援額へ合算しない */
  selfReportedAt: string | null;
  /** 段階6：外部CFの正規データで確認できたもののみ */
  verifiedBackingAt: string | null;
  verifiedBackingAmount: number | null;
}

export interface PageView {
  projectId: string;
  visitorKey: string;
  occurredAt: string;
  sourceClass: SourceClass;
  /** 支援意向率の分母は valid のみ */
  isValid: boolean;
}

export interface Impression {
  projectId: string;
  surface: Surface;
  visitorKey: string;
  occurredAt: string;
}

export interface RelatedClick {
  fromProjectId: string;
  toProjectId: string;
  surface: Surface;
  visitorKey: string;
  occurredAt: string;
}

export interface ProjectChange {
  projectId: string;
  changedAt: string;
  field: string;
  before: string;
  after: string;
}

export interface QualityCheckRecord {
  projectId: string;
  checkedAt: string;
  verdict: QualityVerdict;
  failedItems: string[];
}

/**
 * 実行者の操作イベント。ProjectChange（フィールドのbefore/after）とは別に、
 * 「何が起きたか」を時系列で記録する。人間の管理画面とAIエージェント向けAPIの
 * 両方から参照する（docs/phase1a/architecture.md への追記予定）。
 * 追記専用。更新・削除しない。
 */
export type OperationEventType =
  | 'project_created' | 'project_edited' | 'submitted_for_check'
  | 'quality_check_passed' | 'quality_check_failed' | 'listed' | 'launched';

export interface OperationLog {
  id: string;
  projectId: string;
  actorId: string;
  eventType: OperationEventType;
  detail: Record<string, unknown>;
  occurredAt: string;
}

export interface AbuseReport {
  id: string;
  projectId: string;
  reason: string;
  detail: string;
  reporterEmail: string;
  reportedAt: string;
  resolvedAt: string | null;
  resolution: string | null;
}

/**
 * 実行者へ渡す集計値。
 * 個票を含まない。email を持たせない（docs/phase1a/rls.md §2）。
 */
export interface ProjectMetrics {
  validViews: number;
  verifiedIntents: number;
  intentRate: number;
  watchCount: number;
  watchRate: number;
  intentAmount: number;
  goalAmount: number;
  intentRatio: number;
  unverified: number;
  excluded: number;
  cancelled: number;
  insiderDeclared: number;
  categoryConsent: number;
  reconfirmed: number;
  reconfirmRate: number;
  cfTransition24h: number;
  cfTransitionRate: number;
}
