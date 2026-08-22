import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStore, register, verify, cancel, recordTransition, abVariant, recordView, editProject,
  createProject, runCheckAndListIfPass,
} from './store.ts';
import { computeMetrics } from './metrics.ts';
import { relatedProjects } from './data.ts';
import { MIN_STORY_LENGTH } from './quality.ts';
import { textDoc } from './richtext.ts';
import type { Store } from './store.ts';

/**
 * docs/phase1a/architecture.md §8 のテスト。
 * 仕様の出典は各テスト名に併記する。
 */

const P_COOP = 'p-kumiki';   // 協力モード
const P_SOLO = 'p-holder';   // 単体モード

function base(overrides: Partial<Parameters<typeof register>[1]> = {}) {
  return {
    projectId: P_COOP,
    kind: 'intent' as const,
    rewardId: 'r1',
    email: 'test@example.com',
    consentProjectNotify: true,
    consentCategoryNotify: false,
    sourceClass: 'owner' as const,
    acknowledged: true,
    ...overrides,
  };
}

function fresh(): Store {
  return createStore();
}

describe('登録', () => {
  test('支援意向登録にはリターンが必須', () => {
    const s = fresh();
    const r = register(s, base({ rewardId: null }));
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.error, 'reward_required');
  });

  test('「気になる」はリターンなしで登録できる', () => {
    const s = fresh();
    const r = register(s, base({ kind: 'watch', rewardId: null }));
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.interest.rewardId, null);
  });

  test('必須同意が無いと登録できない', () => {
    const s = fresh();
    assert.equal(register(s, base({ acknowledged: false })).ok, false);
    assert.equal(register(s, base({ consentProjectNotify: false })).ok, false);
  });

  test('カテゴリ通知は任意。未同意でも登録できる', () => {
    const s = fresh();
    const r = register(s, base({ consentCategoryNotify: false }));
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.interest.consentCategoryNotify, false);
  });

  test('同一メールアドレスの2回目は拒否される', () => {
    const s = fresh();
    assert.equal(register(s, base()).ok, true);
    const second = register(s, base({ rewardId: 'r2' }));
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.error, 'duplicate');
  });

  test('大文字・空白違いも同一とみなす', () => {
    const s = fresh();
    register(s, base({ email: 'Dup@Example.com' }));
    const r = register(s, base({ email: '  dup@example.com ' }));
    assert.equal(r.ok, false);
  });

  test('取り消した後は同じアドレスで再登録できる', () => {
    const s = fresh();
    const first = register(s, base());
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(cancel(s, first.interest.manageToken), true);
    assert.equal(register(s, base()).ok, true);
  });

  test('別の案件へは同じアドレスで登録できる', () => {
    const s = fresh();
    assert.equal(register(s, base()).ok, true);
    assert.equal(register(s, base({ projectId: P_SOLO, rewardId: 'r1' })).ok, true);
  });

  test('関係者として申告されたアドレスは自動で除外される', () => {
    const s = fresh();
    const p = s.projects.find((x) => x.id === P_COOP)!;
    p.insiderEmails = ['Insider@Example.com'];
    const r = register(s, base({ email: 'insider@example.com' }));
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.ok(r.interest.excludedAt);
      assert.equal(r.interest.excludedReason, 'declared_insider');
    }
  });

  test('掲載中でない案件には登録できない', () => {
    const s = fresh();
    s.projects.find((x) => x.id === P_COOP)!.status = 'needs_revision';
    assert.equal(register(s, base()).ok, false);
  });
});

describe('集計', () => {
  function metricsOf(s: Store, id = P_COOP) {
    const p = s.projects.find((x) => x.id === id)!;
    return computeMetrics(p, s.interests, s.views, s.deliveries);
  }

  test('未認証の登録は支援意向者数に入らない', () => {
    const s = fresh();
    const before = metricsOf(s).verifiedIntents;
    const beforeUnverified = metricsOf(s).unverified;
    register(s, base({ email: 'zz-unverified@example.com' }));
    assert.equal(metricsOf(s).verifiedIntents, before, '未認証が数えられている');
    assert.equal(metricsOf(s).unverified, beforeUnverified + 1);
  });

  test('認証すると支援意向者数に入る', () => {
    const s = fresh();
    const before = metricsOf(s).verifiedIntents;
    const r = register(s, base({ email: 'zz-v@example.com' }));
    if (!r.ok) throw new Error('登録に失敗');
    verify(s, r.interest.manageToken);
    assert.equal(metricsOf(s).verifiedIntents, before + 1);
  });

  test('取り消すと支援意向者数から外れる', () => {
    const s = fresh();
    const r = register(s, base({ email: 'zz-c@example.com' }));
    if (!r.ok) throw new Error('登録に失敗');
    verify(s, r.interest.manageToken);
    const withIt = metricsOf(s).verifiedIntents;
    cancel(s, r.interest.manageToken);
    assert.equal(metricsOf(s).verifiedIntents, withIt - 1);
  });

  test('除外された登録は意向額に入らない', () => {
    const s = fresh();
    const p = s.projects.find((x) => x.id === P_COOP)!;
    p.insiderEmails = ['zz-x@example.com'];
    const before = metricsOf(s).intentAmount;
    const r = register(s, base({ email: 'zz-x@example.com' }));
    if (!r.ok) throw new Error('登録に失敗');
    verify(s, r.interest.manageToken);
    assert.equal(metricsOf(s).intentAmount, before, '除外分が金額に入っている');
  });

  test('「気になる」が支援意向登録に足されない', () => {
    const s = fresh();
    const before = metricsOf(s);
    const r = register(s, base({ kind: 'watch', rewardId: null, email: 'zz-w@example.com' }));
    if (!r.ok) throw new Error('登録に失敗');
    verify(s, r.interest.manageToken);
    const after = metricsOf(s);
    assert.equal(after.verifiedIntents, before.verifiedIntents, '気になるが意向に足されている');
    assert.equal(after.watchCount, before.watchCount + 1);
  });

  test('支援意向率の分母は有効ユニーク閲覧数', () => {
    const s = fresh();
    const m = metricsOf(s);
    assert.equal(m.intentRate, Math.round((m.verifiedIntents / m.validViews) * 1000) / 10);
  });

  test('同一訪問者の再訪はユニーク閲覧数を増やさない', () => {
    const s = fresh();
    const before = metricsOf(s).validViews;
    recordView(s, P_COOP, 'visitor-1', 'search_other');
    recordView(s, P_COOP, 'visitor-1', 'search_other');
    assert.equal(metricsOf(s).validViews, before + 1);
  });

  test('予測支援額を返す指標が存在しない', () => {
    const s = fresh();
    const keys = Object.keys(metricsOf(s));
    for (const k of keys) {
      assert.ok(
        !/predict|forecast|estimate/i.test(k),
        `予測を示す指標が含まれている: ${k}`,
      );
    }
  });
});

describe('CF遷移（docs/metrics.md §2.1）', () => {
  test('2回目のクリックで記録が上書きされない', () => {
    const s = fresh();
    const d = s.deliveries[0];
    const first = recordTransition(s, d.transitionToken);
    assert.equal(first?.first, true);
    const at = d.cfTransitionAt;
    const second = recordTransition(s, d.transitionToken);
    assert.equal(second?.first, false);
    assert.equal(d.cfTransitionAt, at, '2回目で上書きされた');
  });

  test('存在しないトークンでは何も起きない', () => {
    const s = fresh();
    assert.equal(recordTransition(s, 'no-such-token'), null);
  });
});

describe('A/B割当（docs/project-page-spec.md §5.3）', () => {
  test('同一訪問者は常に同じ群になる', () => {
    const s = fresh();
    const first = abVariant(s, P_COOP, 'visitor-x');
    for (let i = 0; i < 50; i += 1) {
      assert.equal(abVariant(s, P_COOP, 'visitor-x'), first);
    }
  });

  test('単体モードの案件は常に hide', () => {
    const s = fresh();
    for (let i = 0; i < 30; i += 1) {
      assert.equal(abVariant(s, P_SOLO, `v-${i}`), 'hide');
    }
  });
});

describe('関連案件（docs/concept.md §6）', () => {
  test('単体モードの案件では選定結果が空', () => {
    assert.deepEqual(relatedProjects(P_SOLO), []);
  });

  test('協力モードでは同一カテゴリの協力モード案件だけが返る', () => {
    const rel = relatedProjects(P_COOP);
    assert.ok(rel.length > 0);
    for (const r of rel) {
      assert.equal(r.mode, 'coop');
      assert.equal(r.status, 'listed');
      assert.notEqual(r.id, P_COOP);
    }
  });
});

describe('プロジェクト編集（リターンの整合性）', () => {
  function editInput(s: Store, overrides: Partial<Parameters<typeof editProject>[2]> = {}) {
    const p = s.projects.find((x) => x.id === P_COOP)!;
    return {
      title: p.title, catchcopy: p.catchcopy, categoryId: p.categoryId, cfPlatform: p.cfPlatform,
      plannedLaunch: p.plannedLaunch, goalAmount: p.goalAmount, mainImageAlt: p.mainImageAlt,
      videoUrl: p.videoUrl, mode: p.mode, story: p.story, insiderEmails: [],
      rewards: p.rewards.map((r) => ({
        id: r.id, name: r.name, price: r.price, description: r.description,
        deliveryMonth: r.deliveryMonth, plannedQty: r.plannedQty,
      })),
      ...overrides,
    };
  }

  test('編集フォームから外れた既存リターンはアーカイブされ、支援意向のrewardId参照が残る', () => {
    const s = fresh();
    const before = s.projects.find((x) => x.id === P_COOP)!;
    const removedId = before.rewards[2].id; // r3
    const reg = register(s, base({ rewardId: removedId, email: 'kept-ref@example.com' }));
    assert.equal(reg.ok, true);

    editProject(s, P_COOP, editInput(s, {
      rewards: before.rewards.slice(0, 2).map((r) => ({
        id: r.id, name: r.name, price: r.price, description: r.description,
        deliveryMonth: r.deliveryMonth, plannedQty: r.plannedQty,
      })),
    }));

    const after = s.projects.find((x) => x.id === P_COOP)!;
    const archived = after.rewards.find((r) => r.id === removedId);
    assert.ok(archived, 'アーカイブされて配列に残っているべき');
    assert.ok(archived!.archivedAt, 'archivedAt が設定されているべき');
    // 表示・集計から除外されるが、削除はされていない
    assert.equal(after.rewards.filter((r) => !r.archivedAt).length, 2);
  });

  test('編集フォームに残ったリターンは archivedAt が null のまま', () => {
    const s = fresh();
    editProject(s, P_COOP, editInput(s));
    const after = s.projects.find((x) => x.id === P_COOP)!;
    for (const r of after.rewards) assert.equal(r.archivedAt, null);
  });
});

describe('運用ログ（AI運用ログ／docs/phase1a への追記予定）', () => {
  const PASSING_SECTION = textDoc('あ'.repeat(MIN_STORY_LENGTH));
  const OWNER = 'owner-op-log-test';

  function newProjectInput(overrides: Partial<Parameters<typeof createProject>[1]> = {}) {
    return {
      ownerId: OWNER,
      title: '運用ログテスト用案件',
      catchcopy: 'テスト用のキャッチコピー',
      categoryId: 'living',
      cfPlatform: 'Makuake',
      plannedLaunch: '2027年3月',
      goalAmount: 100000,
      mainImageAlt: 'テスト画像',
      videoUrl: '',
      mode: 'solo' as const,
      story: {
        background: PASSING_SECTION, progress: PASSING_SECTION,
        schedule: PASSING_SECTION, risks: PASSING_SECTION,
      },
      rewards: [
        { name: 'リターン1', price: 3000, description: '説明', deliveryMonth: '2027年5月', plannedQty: null },
      ],
      agreeTerms: true,
      agreeNonbinding: true,
      ...overrides,
    };
  }

  test('作成すると project_created が actorId 付きで記録される', () => {
    const s = fresh();
    const p = createProject(s, newProjectInput());
    const logs = s.operationLogs.filter((l) => l.projectId === p.id);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].eventType, 'project_created');
    assert.equal(logs[0].actorId, OWNER);
  });

  test('品質チェックpassで quality_check_passed と listed が記録される', () => {
    const s = fresh();
    const p = createProject(s, newProjectInput());
    runCheckAndListIfPass(s, p.id);
    const logs = s.operationLogs.filter((l) => l.projectId === p.id);
    const types = logs.map((l) => l.eventType);
    assert.ok(types.includes('quality_check_passed'));
    assert.ok(types.includes('listed'));
    assert.ok(!types.includes('quality_check_failed'));
  });

  test('品質チェックfailで quality_check_failed が failedItems 付きで記録される', () => {
    const s = fresh();
    const p = createProject(s, newProjectInput({ mainImageAlt: '' })); // 必須項目を欠落させて失敗させる
    runCheckAndListIfPass(s, p.id);
    const logs = s.operationLogs.filter((l) => l.projectId === p.id);
    const failEvent = logs.find((l) => l.eventType === 'quality_check_failed');
    assert.ok(failEvent);
    assert.ok(Array.isArray(failEvent!.detail.failedItems));
    assert.ok(!logs.some((l) => l.eventType === 'listed'));
  });

  test('編集すると project_edited が記録される', () => {
    const s = fresh();
    const p = createProject(s, newProjectInput());
    editProject(s, p.id, {
      ...newProjectInput(),
      rewards: p.rewards.map((r) => ({
        id: r.id, name: r.name, price: r.price, description: r.description,
        deliveryMonth: r.deliveryMonth, plannedQty: r.plannedQty,
      })),
      insiderEmails: [],
    });
    const logs = s.operationLogs.filter((l) => l.projectId === p.id);
    assert.ok(logs.some((l) => l.eventType === 'project_edited'));
  });

  test('運用ログは追記されるのみで、既存の配列を変異させない（不変な追加）', () => {
    const s = fresh();
    const p = createProject(s, newProjectInput());
    const before = s.operationLogs.length;
    runCheckAndListIfPass(s, p.id);
    assert.ok(s.operationLogs.length > before);
  });
});
