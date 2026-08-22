import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as copy from './copy.ts';

/**
 * 対外表現の規律（docs/concept.md §5 / docs/risks.md §7.1）
 *
 * 禁止表現がコピー定数へ混入していないことを機械的に確かめる。
 * FORBIDDEN_PHRASES 自体は禁止リストなので対象から外す。
 */

function collectStrings(obj: Record<string, unknown>, skip: string[]): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (skip.includes(k)) continue;
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) {
      for (const x of v) {
        if (typeof x === 'string') out.push(x);
        else if (x && typeof x === 'object' && 'text' in x) out.push(String((x as { text: string }).text));
      }
    }
  }
  return out;
}

describe('コピー定数', () => {
  const texts = collectStrings(copy as unknown as Record<string, unknown>, ['FORBIDDEN_PHRASES']);

  test('禁止表現が混入していない', () => {
    for (const phrase of copy.FORBIDDEN_PHRASES) {
      const hit = texts.find((t) => t.includes(phrase));
      assert.equal(hit, undefined, `禁止表現「${phrase}」が含まれる: ${hit}`);
    }
  });

  test('注記ブロックが5項目ある', () => {
    assert.equal(copy.NOTICE_ITEMS.length, 5);
  });

  test('必須同意が4項目ある', () => {
    assert.equal(copy.CONSENT_ITEMS.length, 4);
  });

  test('実行者の同意が5項目ある', () => {
    assert.equal(copy.OWNER_CONSENT_ITEMS.length, 5);
  });

  test('公開通知とカテゴリ通知の文言が別々に定義されている', () => {
    assert.notEqual(copy.CONSENT_PROJECT_NOTIFY, copy.CONSENT_CATEGORY_NOTIFY);
    assert.ok(copy.CONSENT_PROJECT_NOTIFY.length > 0);
    assert.ok(copy.CONSENT_CATEGORY_NOTIFY.length > 0);
  });

  test('検出ルールに未実装の項目が含まれている', () => {
    const notImplemented = copy.DETECTION_RULES.filter((r) => !r.implemented);
    assert.ok(notImplemented.length >= 3, '未実装の開示が3件未満');
    for (const r of notImplemented) {
      assert.ok(r.text.startsWith('※ 未実装：'), `未実装の印がない: ${r.text}`);
    }
  });

  test('レポートが示さないことに予測支援額が含まれている', () => {
    assert.ok(copy.REPORT_NOT_SHOWN.some((t) => t.includes('予測支援額')));
  });

  test('ゲージ注記が実支援でないことを明示している', () => {
    assert.ok(copy.GAUGE_NOTE.includes('実際の支援金額ではなく'));
  });

  test('数量注記が枠を確保しないことを明示している', () => {
    assert.ok(copy.REWARD_LIMIT_NOTE.includes('枠を確保するものではありません'));
  });
});
