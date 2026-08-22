import { generateText } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Youtube, { getEmbedUrlFromYoutubeUrl } from '@tiptap/extension-youtube';
import Image from '@tiptap/extension-image';
import type { StoryKind } from './types.ts';
import { SUPABASE_URL } from './supabase/env.ts';

/**
 * ストーリー各セクションのリッチコンテンツ（note.com風エディタ）。
 * Tiptap/ProseMirror の JSON Document をそのまま保存する。
 *
 * ★ 4セクション構成・表示順は変えず、セクション"内部"だけをリッチ化する
 *   （docs/project-page-spec.md §1.1「自由レイアウトは提供しない」との両立）。
 * ★ 見出し(H2/H3)・太字・斜体・箇条書き・画像・動画埋め込み(YouTube URL貼り付け)。
 *   動画は docs/mvp.md の方針どおりURL埋め込みのみ、ファイルアップロードはしない。
 *   画像は app/api/upload-image 経由でSupabase Storageへアップロードする。
 */

/** Supabase Storage の公開URLプレフィックス。画像srcのホワイトリスト検証に使う */
export const STORAGE_PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/project-images/`;
export interface RichContent {
  type: 'doc';
  content?: unknown[];
}

/** エディタ・表示側・quality.ts が共有するスキーマ定義。3箇所で食い違わせない */
export const RICHTEXT_EXTENSIONS = [
  StarterKit.configure({
    // スコープ外（必要になれば後続フェーズで検討）
    blockquote: false,
    strike: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    heading: { levels: [2, 3] },
  }),
  Youtube.configure({
    // youtube-nocookie.com を使い、視聴前のトラッキングを減らす
    nocookie: true,
    width: 640,
    height: 360,
    modestBranding: true,
  }),
  Image.configure({ inline: false }),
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
    case 'youtube': {
      // watch/youtu.be/embed のどの形式で保存されていても埋め込みURLへ正規化する
      // （setYoutubeVideo コマンドは正規化前のURLをそのまま attrs.src に保存するため）
      const rawSrc = String(node.attrs?.src ?? '');
      const embedUrl = getEmbedUrlFromYoutubeUrl({ url: rawSrc, nocookie: true });
      // 埋め込み元をYouTube(-nocookie)ドメインのみに限定する（保存データの直接改ざんに備えた防御）
      if (!embedUrl || !/^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//.test(embedUrl)) return '';
      const width = Number(node.attrs?.width ?? 640);
      const height = Number(node.attrs?.height ?? 360);
      return `<div class="story-video"><iframe src="${escapeHtml(embedUrl)}" width="${width}" height="${height}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
    }
    case 'image': {
      const src = String(node.attrs?.src ?? '');
      // 自前のSupabase Storage（project-imagesバケット）以外の画像srcは出力しない
      if (!src.startsWith(STORAGE_PUBLIC_PREFIX)) return '';
      const alt = String(node.attrs?.alt ?? '');
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" />`;
    }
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
    case 'image': {
      const src = String(node.attrs?.src ?? '');
      const alt = String(node.attrs?.alt ?? '');
      return `![${alt}](${src})`;
    }
    case 'youtube': {
      const rawSrc = String(node.attrs?.src ?? '');
      const embedUrl = getEmbedUrlFromYoutubeUrl({ url: rawSrc, nocookie: true });
      const id = embedUrl?.match(/\/embed\/([^/?]+)/)?.[1];
      return id ? `[動画: https://www.youtube.com/watch?v=${id}]` : '';
    }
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
