import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { runQualityCheck, MIN_STORY_LENGTH } from './quality.ts';
import { PROJECTS } from './data.ts';
import { textDoc, emptyRichContent } from './richtext.ts';
import type { Project } from './types.ts';

/**
 * docs/phase1a/architecture.md §8
 * 「12項目それぞれが単独で needs_revision を出せる」
 */

function valid(): Project {
  return structuredClone(PROJECTS[0]);
}

describe('自動品質チェック', () => {
  test('モックの掲載中案件はすべて pass する', () => {
    for (const p of PROJECTS) {
      const r = runQualityCheck(p);
      assert.equal(r.verdict, 'pass', `${p.title} が pass しない: ${r.failed.map((f) => f.label).join(', ')}`);
    }
  });

  test('12項目を返す', () => {
    assert.equal(runQualityCheck(valid()).items.length, 12);
  });

  /** 各項目が単独で落ちることを確認する */
  const cases: Array<[string, (p: Project) => void]> = [
    ['required', (p) => { p.story.background = emptyRichContent(); }],
    ['goal', (p) => { p.goalAmount = 0; }],
    ['reward_price', (p) => { p.rewards[0].price = 0; }],
    ['reward_qty', (p) => { p.rewards[0].plannedQty = 0; }],
    ['main_image', (p) => { p.mainImageAlt = ''; }],
    ['story_length', (p) => { p.story.risks = textDoc('あ'.repeat(MIN_STORY_LENGTH - 1)); }],
    ['launch_format', (p) => { p.plannedLaunch = '2026-11'; }],
    ['delivery_format', (p) => { p.rewards[0].deliveryMonth = '2027/3'; }],
    ['agree_terms', (p) => { p.agreeTerms = false; }],
    ['agree_nonbinding', (p) => { p.agreeNonbinding = false; }],
    ['video_url', (p) => { p.videoUrl = 'javascript:alert(1)'; }],
    ['reward_count', (p) => { p.rewards = []; }],
  ];

  for (const [id, breakIt] of cases) {
    test(`${id} が単独で needs_revision になる`, () => {
      const p = valid();
      breakIt(p);
      const r = runQualityCheck(p);
      assert.equal(r.verdict, 'needs_revision', `${id} を壊しても pass した`);
      assert.ok(
        r.failed.some((f) => f.id === id),
        `${id} が failed に含まれない。実際: ${r.failed.map((f) => f.id).join(', ')}`,
      );
    });
  }

  test('ストーリーがちょうど下限文字数なら通る', () => {
    const p = valid();
    p.story.risks = textDoc('あ'.repeat(MIN_STORY_LENGTH));
    assert.equal(runQualityCheck(p).verdict, 'pass');
  });

  test('動画URLが未設定なら通る（任意項目）', () => {
    const p = valid();
    p.videoUrl = '';
    assert.equal(runQualityCheck(p).verdict, 'pass');
  });

  test('数量上限が未設定なら通る（任意項目）', () => {
    const p = valid();
    p.rewards.forEach((r) => { r.plannedQty = null; });
    assert.equal(runQualityCheck(p).verdict, 'pass');
  });
});
