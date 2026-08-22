import type { Project, QualityVerdict } from './types.ts';
import { extractPlainText, isEmptyRichContent } from './richtext.ts';

/**
 * 自動品質チェック（構造化バリデーション12項目）
 * docs/project-page-spec.md §8
 *
 * このチェックは、掲載内容の実現可能性・合法性・商品の品質・説明内容の
 * 真実性を審査するものではない。docs/mvp.md §3.1 を参照。
 */

export interface QualityItem {
  id: string;
  label: string;
  ok: boolean;
}

export interface QualityResult {
  items: QualityItem[];
  failed: QualityItem[];
  verdict: QualityVerdict;
}

const MONTH_RE = /^\d{4}年\d{1,2}月$/;
/** 各ストーリーセクションの最低文字数 */
export const MIN_STORY_LENGTH = 100;

export function runQualityCheck(p: Project): QualityResult {
  const s = p.story;
  const rewards = p.rewards.filter((r) => !r.archivedAt);

  const items: QualityItem[] = [
    {
      id: 'required',
      label: '必須項目がすべて入力されている',
      ok: Boolean(
        p.title && p.catchcopy && p.categoryId && p.cfPlatform && p.plannedLaunch && p.goalAmount,
      ) && [s.background, s.progress, s.schedule, s.risks].every((x) => !isEmptyRichContent(x)),
    },
    {
      id: 'goal',
      label: '目標金額が正の整数である',
      ok: Number.isInteger(p.goalAmount) && p.goalAmount > 0,
    },
    {
      id: 'reward_price',
      label: 'リターン価格が正の整数である',
      ok: rewards.length > 0 && rewards.every((r) => Number.isInteger(r.price) && r.price > 0),
    },
    {
      id: 'reward_qty',
      label: '数量上限が正の整数である（設定した場合）',
      ok: rewards.every((r) => r.plannedQty === null || (Number.isInteger(r.plannedQty) && r.plannedQty > 0)),
    },
    {
      id: 'main_image',
      label: 'メイン画像が1枚以上ある',
      ok: Boolean(p.mainImageAlt),
    },
    {
      id: 'story_length',
      label: `各ストーリーセクションが${MIN_STORY_LENGTH}文字以上ある`,
      ok: [s.background, s.progress, s.schedule, s.risks]
        .every((x) => extractPlainText(x).length >= MIN_STORY_LENGTH),
    },
    {
      id: 'launch_format',
      label: '公開予定日が正しい形式である（YYYY年M月）',
      ok: MONTH_RE.test(p.plannedLaunch ?? ''),
    },
    {
      id: 'delivery_format',
      label: 'リターンの提供予定日が正しい形式である',
      ok: rewards.length > 0 && rewards.every((r) => MONTH_RE.test(r.deliveryMonth ?? '')),
    },
    {
      id: 'agree_terms',
      label: '利用規約への同意が取得されている',
      ok: p.agreeTerms === true,
    },
    {
      id: 'agree_nonbinding',
      label: '非拘束性への同意が取得されている',
      ok: p.agreeNonbinding === true,
    },
    {
      id: 'video_url',
      label: '動画が外部URLの形式である（設定した場合）',
      ok: !p.videoUrl || /^https?:\/\//.test(p.videoUrl),
    },
    {
      id: 'reward_count',
      label: 'リターンが1件以上登録されている',
      ok: rewards.length >= 1,
    },
  ];

  const failed = items.filter((i) => !i.ok);
  return { items, failed, verdict: failed.length === 0 ? 'pass' : 'needs_revision' };
}
