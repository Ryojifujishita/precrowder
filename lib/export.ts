import type { Project } from './types.ts';
import { categoryName } from './data.ts';
import { formatYen } from './metrics.ts';
import { renderToMarkdown, extractPlainText } from './richtext.ts';

/**
 * 本番CFへの転記用出力（docs/project-page-spec.md §11）
 *
 * ★ 各サービス専用の完全自動変換は目指さない。
 *   人が本番ページへ転記しやすい形を提供するにとどめる。
 */

export function toMarkdown(p: Project): string {
  const rewards = p.rewards.filter((r) => !r.archivedAt);
  return [
    `# ${p.title}`,
    '',
    p.catchcopy,
    '',
    `- カテゴリ：${categoryName(p.categoryId)}`,
    `- 想定プラットフォーム：${p.cfPlatform}`,
    `- 想定公開時期：${p.plannedLaunch}`,
    `- 目標金額：${formatYen(p.goalAmount)}円`,
    '',
    '## なぜ作るのか',
    '',
    renderToMarkdown(p.story.background),
    '',
    '## 現在の進捗',
    '',
    renderToMarkdown(p.story.progress),
    '',
    '## これからのスケジュール',
    '',
    renderToMarkdown(p.story.schedule),
    '',
    '## リスクと課題',
    '',
    renderToMarkdown(p.story.risks),
    '',
    '## リターン',
    '',
    ...rewards.flatMap((r) => [
      `### ${r.name}（${formatYen(r.price)}円）`,
      '',
      r.description,
      '',
      `提供予定：${r.deliveryMonth}${r.plannedQty ? `／予定数量：${r.plannedQty}` : ''}`,
      '',
    ]),
  ].join('\n');
}

export function toPlainText(p: Project): string {
  return toMarkdown(p).replace(/^#+ /gm, '').replace(/\*\*/g, '');
}

function csvCell(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export function rewardsToCsv(p: Project): string {
  const header = ['リターン名', '価格', '内容', '提供予定時期', '予定数量'];
  const rows = p.rewards
    .filter((r) => !r.archivedAt)
    .map((r) => [r.name, r.price, r.description, r.deliveryMonth, r.plannedQty ?? '']);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}
