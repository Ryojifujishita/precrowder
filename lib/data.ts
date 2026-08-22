import type {
  Category, Interest, NotificationDelivery, PageView, Project, Reward,
} from './types.ts';
import { textDoc } from './richtext.ts';

/**
 * 開発用のモックデータ層。
 *
 * Supabase を接続するまでの暫定。差し替えるのはこのファイルだけになるよう、
 * 呼び出し側は下の関数だけを使う。
 *
 * 本番では docs/phase1a/schema.sql のテーブルと
 * docs/phase1a/rls.md の集計関数に置き換える。
 * その際、interests をクライアントから直接読まない構造を維持すること。
 */

export const CATEGORIES: Category[] = [
  { id: 'living', nameJa: '生活雑貨・インテリア', sortOrder: 10 },
  { id: 'gadget', nameJa: 'ガジェット・家電', sortOrder: 20 },
  { id: 'stationery', nameJa: '文具・ステーショナリー', sortOrder: 30 },
  { id: 'kitchen', nameJa: 'キッチン・調理', sortOrder: 40 },
  { id: 'outdoor', nameJa: 'アウトドア', sortOrder: 50 },
];

export function categoryName(id: string): string {
  return CATEGORIES.find((c) => c.id === id)?.nameJa ?? id;
}

function reward(
  projectId: string, id: string, name: string, price: number,
  description: string, deliveryMonth: string, plannedQty: number | null, sortOrder: number,
): Reward {
  return { id, projectId, name, price, description, deliveryMonth, plannedQty, sortOrder, archivedAt: null };
}

const P1 = 'p-kumiki';
const P2 = 'p-tray';
const P3 = 'p-holder';

export const PROJECTS: Project[] = [
  {
    id: P1, ownerId: 'owner-1',
    title: '接着剤もネジも使わない、組み木のノートPCスタンド',
    catchcopy: '木と木の噛み合わせだけで立つ。工具なしで30秒で組めて、平らに分解して持ち運べます。',
    categoryId: 'living', cfPlatform: 'Makuake', plannedLaunch: '2026年11月',
    goalAmount: 800000, status: 'listed', mode: 'coop', showGauge: false,
    mainImageAlt: '組み立てた状態を正面から', videoUrl: '', cfUrl: '',
    story: {
      background: textDoc(
        'カフェで4時間ほど作業すると、首の後ろが痛くなります。市販のスタンドを3つ買いましたが、重い・かさばる・たわむで、どれも使わなくなりました。祖父が建具職人で、継ぎ手だけで組む構造を知っていたので、それでスタンドが作れないかと考えたのが始まりです。',
      ),
      progress: textDoc(
        '2023年秋から試作を続けて7代目です。ビーチ材の6代目で3.5kgのノートPCを載せた連続荷重試験を200時間実施し、継ぎ手のゆるみと天板のたわみが基準内であることを確認しました。現行7代目は本体182g、分解時の最大厚13mm。国内の家具工場1社から300台以上での量産見積もりを取得済みです。',
      ),
      schedule: textDoc(
        '2026年11月上旬に公開し、12月末に締め切る予定です。2027年1月に工場へ発注し、2月に量産、3月中の発送開始を見込んでいます。ウォールナット材のリターンは材料の入荷時期の関係で4月の発送予定です。公開までは実機を知人に使ってもらい使用感を集めます。',
      ),
      risks: textDoc(
        '無垢材のため1台ごとに木目と色味が異なります。ウォールナット材の仕入れ価格が上昇しており、その場合は価格ではなく提供数量を減らして調整します。工場の枠確保には12月中の内示が必要で、支援が想定を下回ると発送が1〜2か月遅れる可能性があります。15インチ以上の機種は未検証です。個人での製造販売は今回が初めてです。',
      ),
    },
    rewards: [
      reward(P1, 'r1', '早割・スタンダード（ビーチ材）1台', 4800,
        '本体1台と収納用の布ケース。想定小売価格6,400円のところ、公開後72時間限定の価格です。', '2027年3月', 50, 1),
      reward(P1, 'r2', '2台セット（ビーチ材）', 7600,
        '本体2台と布ケース2枚。自宅と職場に置く方、ご家族と分ける方向けです。1台あたり3,800円になります。', '2027年3月', 30, 2),
      reward(P1, 'r3', 'ウォールナット材・限定 1台', 9800,
        '本体1台と革製の収納ケース。濃い色味と経年変化が楽しめます。材料の確保数に限りがあります。', '2027年4月', 20, 3),
    ],
    insiderEmails: [], agreeTerms: true, agreeNonbinding: true,
    createdAt: '2026-08-01T00:00:00.000Z', listedAt: '2026-08-01T00:00:00.000Z', launchedAt: null,
  },
  {
    id: P2, ownerId: 'owner-2',
    title: '積み重ねられる無垢材の小物トレー',
    catchcopy: '使わないときは重ねてしまえる、机の上の定位置。',
    categoryId: 'living', cfPlatform: '未定', plannedLaunch: '2027年1月',
    goalAmount: 400000, status: 'listed', mode: 'coop', showGauge: false,
    mainImageAlt: '3サイズを重ねた状態', videoUrl: '', cfUrl: '',
    story: {
      background: textDoc(
        '鍵と財布の置き場所が毎日変わって、朝に探す時間が無駄でした。決まった場所に置く習慣をつくるには、まず置き場所そのものが必要だと考えました。既製品は大きすぎるか、逆に浅すぎて鍵が滑り落ちるかのどちらかでした。',
      ),
      progress: textDoc(
        '試作4代目です。S・M・Lの3サイズが入れ子になる寸法を確定し、重ねた状態の高さを42mmに収めました。角の丸み半径を3回作り直して、指がかかる形にしています。塗装は植物性オイル仕上げで確定しました。',
      ),
      schedule: textDoc(
        '2027年1月上旬に公開し、2月末に締め切る予定です。3月上旬に木材を発注し、3月中に切削と研磨、4月上旬から塗装に入って、4月中の発送開始を見込んでいます。塗装工程の外注先が確定していないため、内製に切り替える場合は納期が1か月ほど延びる可能性があります。',
      ),
      risks: textDoc(
        '無垢材のため、1枚ごとに木目と色味が異なります。写真とまったく同じ見た目にはなりません。塗装工程の外注先が未確定で、内製に切り替える場合は納期が1か月ほど延びます。オイル仕上げのため水濡れに弱く、その点をご理解いただける方だけにお届けしたいと考えています。個人での量産と発送は今回が初めてです。',
      ),
    },
    rewards: [
      reward(P2, 'r1', '3枚セット', 3200, 'S・M・Lの3サイズ。', '2027年4月', 80, 1),
      reward(P2, 'r2', '6枚セット', 5800, '3サイズ×2組。', '2027年4月', 40, 2),
    ],
    insiderEmails: [], agreeTerms: true, agreeNonbinding: true,
    createdAt: '2026-08-12T00:00:00.000Z', listedAt: '2026-08-12T00:00:00.000Z', launchedAt: null,
  },
  {
    id: P3, ownerId: 'owner-3',
    title: '磁石でつながる木製ケーブルホルダー',
    catchcopy: '机のふちに置くだけ。ケーブルが落ちません。',
    categoryId: 'gadget', cfPlatform: 'CAMPFIRE', plannedLaunch: '2026年12月',
    goalAmount: 300000, status: 'listed', mode: 'solo', showGauge: false,
    mainImageAlt: '机のふちに取り付けた状態', videoUrl: '', cfUrl: '',
    story: {
      background: textDoc(
        '充電ケーブルが机の裏に落ちるのが毎日つらく、そのたびに机の下へ潜っていました。粘着テープ式のホルダーは何度か買いましたが、剥がれるか跡が残るかのどちらかで長続きしませんでした。置くだけで済むものが欲しいと考えました。',
      ),
      progress: textDoc(
        '磁力の調整を6回やり直しました。強すぎるとケーブルを抜くときに本体ごと持ち上がり、弱すぎると保持できません。直径2.5mm・3.5mm・4.5mmの3種類のケーブルで保持を確認しています。木部は端材を使う前提で図面を引きました。',
      ),
      schedule: textDoc(
        '2026年12月上旬に公開し、1月末に締め切る予定です。2月上旬に磁石と木材を発注し、2月中に組み立て、3月中の発送開始を見込んでいます。磁石の入荷が遅れた場合は全体が1か月ほどずれます。公開までは3種類のケーブルで保持の検証を続けます。',
      ),
      risks: textDoc(
        '磁石の入手経路が1社に依存しており、供給が止まると発送が遅れます。直径5mmを超える太いケーブルは未検証で、公開までに確認して結果を記載します。木部は端材を使うため、色味と木目が1個ずつ異なり、写真とまったく同じ見た目にはなりません。個人での量産と発送は今回が初めてです。',
      ),
    },
    rewards: [
      reward(P3, 'r1', '2個セット', 1800, 'ホルダー2個。', '2027年3月', 100, 1),
      reward(P3, 'r2', '5個セット', 4200, 'ホルダー5個。', '2027年3月', 50, 2),
    ],
    insiderEmails: [], agreeTerms: true, agreeNonbinding: true,
    createdAt: '2026-08-20T00:00:00.000Z', listedAt: '2026-08-20T00:00:00.000Z', launchedAt: null,
  },
];

/* --- サンプルの閲覧・登録 --------------------------------------------- */

export const VIEWS: PageView[] = Array.from({ length: 60 }, (_, i) => ({
  projectId: P1,
  visitorKey: `seed-${i}`,
  occurredAt: '2026-08-10T00:00:00.000Z',
  sourceClass: i < 45 ? 'owner' : i < 54 ? 'shared_audience' : 'search_other',
  isValid: true,
}));

export const INTERESTS: Interest[] = [
  ['a', 'intent', 'r1', 'owner', true],
  ['b', 'intent', 'r1', 'owner', false],
  ['c', 'intent', 'r2', 'owner', true],
  ['d', 'intent', 'r2', 'shared_audience', false],
  ['e', 'intent', 'r3', 'search_other', true],
  ['f', 'watch', null, 'owner', false],
].map(([n, kind, rid, src, cc], i) => ({
  id: `i-${n}`,
  projectId: P1,
  kind: kind as Interest['kind'],
  rewardId: rid as string | null,
  email: `${n}@example.com`,
  emailNorm: `${n}@example.com`,
  manageToken: `tok-${n}`,
  verifiedAt: i < 5 ? '2026-08-11T00:00:00.000Z' : null,
  consentProjectNotify: true,
  consentCategoryNotify: cc as boolean,
  sourceClass: src as Interest['sourceClass'],
  excludedAt: null,
  excludedReason: null,
  cancelledAt: null,
  createdAt: '2026-08-11T00:00:00.000Z',
}));

export const DELIVERIES: NotificationDelivery[] = INTERESTS
  .filter((i) => i.verifiedAt)
  .map((i) => ({
    interestId: i.id, projectId: i.projectId, transitionToken: `tt-${i.id}`,
    reconfirmSentAt: null, reconfirmRespondedAt: null, unsubscribedAt: null,
    notifySentAt: null, notifyOpenedAt: null, cfTransitionAt: null,
    selfReportedAt: null, verifiedBackingAt: null, verifiedBackingAmount: null,
  }));

/* --- 取得関数。呼び出し側はここだけを使う --------------------------- */

export function listedProjects(categoryId?: string): Project[] {
  return PROJECTS
    .filter((p) => p.status === 'listed' && (!categoryId || p.categoryId === categoryId))
    .sort((a, b) => String(b.listedAt).localeCompare(String(a.listedAt)));
}

export function getProject(id: string): Project | undefined {
  return PROJECTS.find((p) => p.id === id);
}

/**
 * 関連案件の選定（docs/phase1a/architecture.md §4.4）
 * 単体モードでは空を返す。高度なレコメンドは作らない。
 */
export function relatedProjects(projectId: string): Project[] {
  const p = getProject(projectId);
  if (!p || p.mode !== 'coop') return [];
  const base = p.rewards[0]?.price ?? 0;
  return PROJECTS
    .filter((x) => x.id !== p.id && x.mode === 'coop' && x.status === 'listed' && x.categoryId === p.categoryId)
    .sort((a, b) => Math.abs((a.rewards[0]?.price ?? 0) - base) - Math.abs((b.rewards[0]?.price ?? 0) - base))
    .slice(0, 3);
}

export function usedCategories(): Category[] {
  const ids = new Set(PROJECTS.filter((p) => p.status === 'listed').map((p) => p.categoryId));
  return CATEGORIES.filter((c) => ids.has(c.id));
}
