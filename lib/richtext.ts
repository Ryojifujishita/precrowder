import { generateText } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import type { StoryKind } from './types.ts';

/**
 * ストーリー各セクションのリッチコンテンツ（note.com風エディタ）。
 * Tiptap/ProseMirror の JSON Document をそのまま保存する。
 *
 * ★ 4セクション構成・表示順は変えず、セクション"内部"だけをリッチ化する
 *   （docs/project-page-spec.md §1.1「自由レイアウトは提供しない」との両立）。
 * ★ Phase 1 のスキーマは見出し(H2/H3)・太字・斜体・箇条書きのみ。
 *   画像・動画は後続フェーズで拡張する。
 */
export interface RichContent {
  type: 'doc';
  content?: unknown[];
}

/** エディタ・表示側・quality.ts が共有するスキーマ定義。3箇所で食い違わせない */
export const RICHTEXT_EXTENSIONS = [
  StarterKit.configure({
    // Phase 1 のスコープ外（後続フェーズで検討）
    blockquote: false,
    strike: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    heading: { levels: [2, 3] },
  }),
];

export function isEmptyRichContent(doc: RichContent | null | undefined): boolean {
  if (!doc || !Array.isArray(doc.content)) return true;
  return extractPlainText(doc).trim().length === 0;
}

/** 装飾を除いたプレーンテキスト。文字数カウント・検索に使う */
export function extractPlainText(doc: RichContent): string {
  if (!doc || !Array.isArray(doc.content)) return '';
  try {
    return generateText(doc as never, RICHTEXT_EXTENSIONS);
  } catch {
    return '';
  }
}

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPE_MAP[c]);
}

interface PMNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  text?: string;
  marks?: Array<{ type: string }>;
}

function renderMarks(text: string, marks: Array<{ type: string }> = []): string {
  let out = escapeHtml(text);
  for (const m of marks) {
    if (m.type === 'bold') out = `<strong>${out}</strong>`;
    else if (m.type === 'italic') out = `<em>${out}</em>`;
  }
  return out;
}

function renderNode(node: PMNode): string {
  const children = (node.content ?? []).map(renderNode).join('');
  switch (node.type) {
    case 'paragraph':
      return `<p>${children}</p>`;
    case 'heading': {
      const level = Number(node.attrs?.level ?? 2);
      const tag = level === 3 ? 'h3' : 'h2';
      return `<${tag}>${children}</${tag}>`;
    }
    case 'bulletList':
      return `<ul>${children}</ul>`;
    case 'orderedList':
      return `<ol>${children}</ol>`;
    case 'listItem':
      return `<li>${children}</li>`;
    case 'hardBreak':
      return '<br/>';
    case 'text':
      return renderMarks(node.text ?? '', node.marks);
    default:
      // 未知のノード種別は中身だけ通す（許可リスト外のタグを絶対に出さない）
      return children;
  }
}

/**
 * サーバーサイドでHTMLへレンダリングする。DOMを介さない自前の再帰変換なので、
 * 許可したノード・マーク種別（renderNode/renderMarks の switch/if）以外は
 * 構造として出力されえない（ホワイトリスト方式）。
 */
export function renderToHtml(doc: RichContent): string {
  if (!doc || !Array.isArray(doc.content)) return '';
  return doc.content.map((n) => renderNode(n as PMNode)).join('');
}

function renderMarksMd(text: string, marks: Array<{ type: string }> = []): string {
  let out = text;
  for (const m of marks) {
    if (m.type === 'bold') out = `**${out}**`;
    else if (m.type === 'italic') out = `*${out}*`;
  }
  return out;
}

function renderNodeMd(node: PMNode): string {
  switch (node.type) {
    case 'paragraph':
      return (node.content ?? []).map(renderNodeMd).join('');
    case 'heading': {
      const level = Number(node.attrs?.level ?? 2);
      return `${'#'.repeat(level)} ${(node.content ?? []).map(renderNodeMd).join('')}`;
    }
    case 'bulletList':
      return (node.content ?? []).map((li) => `- ${(li.content ?? []).map(renderNodeMd).join('')}`).join('\n');
    case 'orderedList':
      return (node.content ?? []).map((li, i) => `${i + 1}. ${(li.content ?? []).map(renderNodeMd).join('')}`).join('\n');
    case 'listItem':
      return (node.content ?? []).map(renderNodeMd).join('');
    case 'hardBreak':
      return '\n';
    case 'text':
      return renderMarksMd(node.text ?? '', node.marks);
    default:
      return (node.content ?? []).map(renderNodeMd).join('');
  }
}

/** 本番CFへの転記用Markdown出力向け。装飾（見出し・太字・箇条書き）をできるだけ保持する */
export function renderToMarkdown(doc: RichContent): string {
  if (!doc || !Array.isArray(doc.content)) return '';
  return doc.content.map((n) => renderNodeMd(n as PMNode)).join('\n\n');
}

const STORY_PRESETS: Record<StoryKind, { heading: string; guide: string }> = {
  background: {
    heading: '作ろうと思ったきっかけ',
    guide: 'なぜこの商品を作ろうと思ったのか、原体験や課題感を書いてください（100文字以上）。',
  },
  progress: {
    heading: '現在の進捗',
    guide: '試作の段階、確認できたこと、今できていることを具体的に書いてください（100文字以上）。',
  },
  schedule: {
    heading: 'これからのスケジュール',
    guide: '公開予定日までに何をするか、公開後の発送時期などを書いてください（100文字以上）。',
  },
  risks: {
    heading: 'リスクと課題',
    guide: '想定される遅延・品質のばらつき・未検証の点など、正直に書いてください（100文字以上）。',
  },
};

/** 新規作成時の「デフォルトPreset」。実際に編集可能な初期コンテンツとして返す */
export function createDefaultStory(kind: StoryKind): RichContent {
  const preset = STORY_PRESETS[kind];
  return {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: preset.heading }] },
      { type: 'paragraph', content: [{ type: 'text', text: preset.guide }] },
    ],
  };
}

export function emptyRichContent(): RichContent {
  return { type: 'doc', content: [] };
}

/** プレーン文字列を単一段落のRichContentに包む。移行・テスト用 */
export function textDoc(text: string): RichContent {
  if (!text) return emptyRichContent();
  return { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
}
