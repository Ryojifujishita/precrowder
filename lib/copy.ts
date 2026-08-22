/**
 * 変更してはいけない文言。
 *
 * 出典： docs/legal/consent-copy.md / templates/README.md
 * 法務・規約上の意味を持つため、コンポーネントへ直書きせずここから参照する。
 * 文言を短縮・言い換えしない。専門家確認後に変える場合も、この1ファイルだけを直す。
 */

/** プロジェクトページ下部の注記ブロック（docs/concept.md §8） */
export const NOTICE_ITEMS = [
  'このページはクラウドファンディング本番ではありません。商品の販売や決済は行っていません',
  '「支援したい」の登録に購入義務はありません。金銭のやりとりも発生しません',
  '商品や数量限定の枠を確保するものではありません',
  '掲載内容は制作者の自己申告です。運営は内容の真実性や商品の実現性を保証しません',
  '本番クラウドファンディングの審査通過を保証するものではありません',
] as const;

/** リターンの数量上限の直下（docs/project-page-spec.md §2） */
export const REWARD_LIMIT_NOTE =
  '※ この数量は本番クラウドファンディングで予定している数です。このページで枠を確保するものではありません。';

/** 金額ベースの達成率ゲージの注記（docs/concept.md §7） */
export const GAUGE_NOTE = 'これは実際の支援金額ではなく、購入意向の集計です。';

/** 一覧カード上の短縮ゲージラベル。文字数制約があるため「意向」の語だけは必ず残す */
export const GAUGE_LABEL_SHORT = '意向額の達成率';

/** 主CTAの直下 */
export const CTA_NOTE = 'どちらも購入の申し込みではありません。金銭のやりとりは発生しません。';

/** リターン選択の上に置く説明 */
export const REWARD_PICK_NOTE =
  '現時点で「この内容・この価格なら支援したい」と思うものをひとつ選んでください。購入の申し込みではありません。';

/** 登録フォームの必須同意4項目（docs/legal/consent-copy.md §1.2） */
export const CONSENT_ITEMS = [
  'この登録に購入義務がないことを理解しました',
  'このページでは商品の販売や決済が行われないことを理解しました',
  '商品や数量限定の枠が確保されるものではないことを理解しました',
  '掲載内容がプロジェクト作成者による自己申告であり、運営が内容の真実性や商品の実現性を保証しないことを理解しました',
] as const;

/**
 * 通知の同意。
 * 必ず2つに分ける。1つのチェックボックスにまとめない（docs/risks.md §1.2）。
 * カテゴリ通知は任意であり、初期状態でチェックしない。
 */
export const CONSENT_PROJECT_NOTIFY =
  'このプロジェクトが本番のクラウドファンディングで公開された際に、お知らせメールを受け取ります';
export const CONSENT_CATEGORY_NOTIFY =
  '同じカテゴリの新しいプロジェクトのお知らせを受け取ります';

/** 実行者の掲載申請時の同意（docs/legal/consent-copy.md §5.1） */
export const OWNER_CONSENT_ITEMS = [
  '掲載内容が自己申告であり、運営が内容の真実性・実現可能性を審査・保証しないことを理解しました',
  '支援意向登録が非拘束であり、集まった数字が実際の支援を保証するものではないことを理解しました',
  '運営が本番クラウドファンディングの審査通過を保証しないことを理解しました',
  '新着一覧への掲載機会は提供されるが、表示回数や支援意向が集まることは保証されないことを理解しました',
  '登録者のメールアドレスが提供されず、通知配信は運営が代行することを理解しました',
] as const;

/** 需要検証レポートの「本レポートが示さないこと」（docs/project-page-spec.md §9.1） */
export const REPORT_NOT_SHOWN = [
  '予測支援額、および意向額に係数を掛けた推定値',
  '本番クラウドファンディングでの達成見込み',
  '掲載内容の真実性、商品の実現可能性',
  '本番クラウドファンディングの審査通過可否',
  '広告費の削減額などの推定値',
] as const;

/**
 * 不正検出ルールの概要。
 * 未実装の項目も必ず開示する（docs/project-page-spec.md §7.5）。
 */
export const DETECTION_RULES: ReadonlyArray<{ text: string; implemented: boolean }> = [
  { text: '認証済みメールアドレス単位で、1プロジェクトにつき1登録', implemented: true },
  { text: '同一リターンへの重複登録を防止', implemented: true },
  { text: 'アカウント単位・IP単位のレート制限', implemented: true },
  { text: 'CAPTCHAによるボット対策', implemented: true },
  { text: '作成者本人および関係者の申告による除外', implemented: true },
  { text: '※ 未実装：端末単位の判定', implemented: false },
  { text: '※ 未実装：使い捨てメールアドレスの判定', implemented: false },
  { text: '※ 未実装：行動パターンによる異常検知', implemented: false },
];

export const DETECTION_CAVEAT =
  'メール認証で保証できるのは、そのメールアドレスを受信できることのみです。同一人物が複数のメールアドレスで登録することは、現時点の仕組みでは検出できません。数字の妥当性は、「登録日時の分布」「流入元の分布」とあわせてご判断ください。';

/** 運用ログのイベント種別ラベル（実行者向け管理画面・AIエージェント向けAPI共通） */
export const OPERATION_EVENT_LABELS: Record<string, string> = {
  project_created: 'プロジェクトを作成',
  project_edited: 'プロジェクトを編集',
  submitted_for_check: '掲載申請',
  quality_check_passed: '自動品質チェック：合格',
  quality_check_failed: '自動品質チェック：要修正',
  listed: '掲載開始',
  launched: '本番公開',
};

/** 掲載機会について（docs/concept.md §8） */
export const LISTING_OPPORTUNITY_NOTE =
  '掲載が承認されたすべてのプロジェクトが、新着一覧に掲載されます。ただし、表示回数や支援意向が集まることを保証するものではありません。';

/**
 * 対外表現の禁止リスト（docs/concept.md §5）。
 * テストで、このリストの語が他のコピー定数に混入していないことを確認する。
 */
export const FORBIDDEN_PHRASES = [
  '広告が完全に不要',
  '広告が不要',
  '無料で十分',
  '掲載するだけで支援者',
  '早期リターンを確保',
  '目に触れる機会を保証',
] as const;
