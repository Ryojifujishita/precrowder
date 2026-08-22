import type { CSSProperties } from 'react';

/**
 * 実画像アップロード未実装（Phase 1B）の間、一覧・詳細のサムネイル領域を
 * 単色グレーの「サムネイル」文字だけの表示から、カテゴリごとに固定した
 * グラデーションへ差し替える。カテゴリIDをハッシュ化して色相を決めるため
 * 見た目は毎回同じになる。
 */

const HUE_BY_CATEGORY: Record<string, number> = {
  living: 18,      // 生活雑貨・インテリア：温かいオレンジ
  gadget: 205,      // ガジェット・家電：青
  stationery: 275,  // 文具・ステーショナリー：紫
  kitchen: 150,     // キッチン・調理：緑
  outdoor: 95,      // アウトドア：黄緑
};

function hashHue(categoryId: string): number {
  let h = 0;
  for (let i = 0; i < categoryId.length; i += 1) h = (h * 31 + categoryId.charCodeAt(i)) % 360;
  return h;
}

export function placeholderStyle(categoryId: string): CSSProperties {
  const hue = HUE_BY_CATEGORY[categoryId] ?? hashHue(categoryId || 'x');
  return {
    background: `linear-gradient(135deg, hsl(${hue} 70% 88%) 0%, hsl(${(hue + 28) % 360} 65% 76%) 100%)`,
  };
}

/** サムネイル上に表示する記号（頭文字の代わり、装飾用） */
export function placeholderGlyph(categoryId: string): string {
  const hue = HUE_BY_CATEGORY[categoryId] ?? hashHue(categoryId || 'x');
  return String.fromCharCode(0x25a0 + (hue % 6)); // ■▲●等の幾何学記号を巡回
}
