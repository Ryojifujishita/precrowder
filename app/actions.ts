'use server';

import { redirect, notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  getStore, register, verify, cancel, changeReward, setConsent,
  respondReconfirm, recordTransition, submitReport, editProject, runCheckAndListIfPass,
  createProject,
} from '@/lib/store.ts';
import type { InterestKind, SourceClass } from '@/lib/types.ts';
import { CONSENT_ITEMS } from '@/lib/copy.ts';
import { getAuthedUser } from '@/lib/supabase/server.ts';
import { emptyRichContent, type RichContent } from '@/lib/richtext.ts';

/**
 * StoryEditor（app/owner/_components/StoryEditor.tsx）が hidden input に
 * JSON.stringify(editor.getJSON()) を書き込む。ここでパースし直す。
 * 壊れたJSONが来ても落ちないよう、空のRichContentへフォールバックする。
 */
function parseStoryField(formData: FormData, key: string): RichContent {
  const raw = formData.get(key);
  if (typeof raw !== 'string' || !raw) return emptyRichContent();
  try {
    const parsed = JSON.parse(raw);
    return parsed && parsed.type === 'doc' ? parsed : emptyRichContent();
  } catch {
    return emptyRichContent();
  }
}

/**
 * Server Actions。
 *
 * ★ interests に触れる処理は例外なくサーバー側で行う
 *   （docs/phase1a/architecture.md §3）。
 *   Supabase 接続後は service_role クライアントを使う。
 */

const ERROR_MESSAGES: Record<string, string> = {
  reward_required: '希望するリターンを選んでください。',
  duplicate:
    'このメールアドレスは、すでにこのプロジェクトへ登録されています。1つのプロジェクトにつき1回までの登録です。',
  invalid_email: 'メールアドレスの形式をご確認ください。',
  consent_required: '確認事項すべてと、公開通知への同意が必要です。',
  project_not_listed: 'このプロジェクトは現在登録を受け付けていません。',
};

export interface FormState {
  error?: string;
}

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const store = getStore();
  const projectId = String(formData.get('projectId') ?? '');
  const kind = String(formData.get('kind') ?? 'intent') as InterestKind;

  // 必須同意4項目がすべてチェックされているか
  const acknowledged = CONSENT_ITEMS.every((_, i) => formData.get(`ack${i}`) === 'on');

  const result = register(store, {
    projectId,
    kind,
    rewardId: (formData.get('rewardId') as string) || null,
    email: String(formData.get('email') ?? ''),
    consentProjectNotify: formData.get('consentProject') === 'on',
    consentCategoryNotify: formData.get('consentCategory') === 'on',
    sourceClass: (String(formData.get('source') ?? 'search_other') as SourceClass),
    acknowledged,
  });

  if (!result.ok) {
    return { error: ERROR_MESSAGES[result.error] ?? '登録できませんでした。' };
  }
  redirect(`/sent/${result.interest.manageToken}`);
}

export async function verifyAction(manageToken: string): Promise<void> {
  verify(getStore(), manageToken);
  revalidatePath(`/verify/${manageToken}`);
}

export async function cancelAction(formData: FormData): Promise<void> {
  const token = String(formData.get('manageToken') ?? '');
  cancel(getStore(), token);
  revalidatePath(`/i/${token}`);
}

export async function changeRewardAction(formData: FormData): Promise<void> {
  const token = String(formData.get('manageToken') ?? '');
  changeReward(getStore(), token, String(formData.get('rewardId') ?? ''));
  revalidatePath(`/i/${token}`);
}

export async function setConsentAction(formData: FormData): Promise<void> {
  const token = String(formData.get('manageToken') ?? '');
  const key = String(formData.get('key') ?? '') as 'consentProjectNotify' | 'consentCategoryNotify';
  setConsent(getStore(), token, key, formData.get('value') === 'on');
  revalidatePath(`/i/${token}`);
}

export async function reconfirmAction(formData: FormData): Promise<void> {
  const token = String(formData.get('manageToken') ?? '');
  respondReconfirm(getStore(), token, formData.get('keep') === '1');
  revalidatePath(`/i/${token}/reconfirm`);
}

/**
 * CF遷移の記録。
 * 2回目以降は上書きしない（lib/store.ts の recordTransition が担保）。
 */
export async function transitionAction(transitionToken: string): Promise<void> {
  recordTransition(getStore(), transitionToken);
}

export interface ReportFormState {
  error?: string;
  done?: boolean;
}

export async function reportAction(
  _prev: ReportFormState,
  formData: FormData,
): Promise<ReportFormState> {
  const projectId = String(formData.get('projectId') ?? '');
  const reason = String(formData.get('reason') ?? '');
  if (!projectId || !reason) return { error: '通報の理由を選択してください。' };

  const report = submitReport(getStore(), {
    projectId,
    reason,
    detail: String(formData.get('detail') ?? ''),
    reporterEmail: String(formData.get('email') ?? ''),
  });
  if (!report) return { error: 'プロジェクトが見つかりませんでした。' };
  return { done: true };
}

export interface EditFormState {
  error?: string;
}

/**
 * プロジェクトの編集。
 * ★ 掲載中の案件が違反する内容に変わった場合、editProject 内で自動的に非掲載へ戻す。
 */
export async function editProjectAction(
  _prev: EditFormState,
  formData: FormData,
): Promise<EditFormState> {
  const projectId = String(formData.get('projectId') ?? '');
  const store = getStore();
  const existing = store.projects.find((p) => p.id === projectId);
  if (!existing) return { error: 'プロジェクトが見つかりませんでした。' };

  const user = await getAuthedUser();
  if (!user || existing.ownerId !== user.id) return { error: 'この操作を行う権限がありません。' };

  const rewards = [0, 1, 2]
    .map((i) => ({
      id: existing.rewards[i]?.id ?? `r${i + 1}`,
      name: String(formData.get(`rn${i}`) ?? ''),
      price: Number(formData.get(`rp${i}`) ?? 0),
      description: String(formData.get(`rd${i}`) ?? ''),
      deliveryMonth: String(formData.get(`rt${i}`) ?? ''),
      plannedQty: formData.get(`rl${i}`) ? Number(formData.get(`rl${i}`)) : null,
    }))
    .filter((r) => r.name && r.price > 0);

  const insiderEmails = String(formData.get('insiders') ?? '')
    .split('\n').map((s) => s.trim()).filter(Boolean);

  editProject(store, projectId, {
    title: String(formData.get('title') ?? ''),
    catchcopy: String(formData.get('catchcopy') ?? ''),
    categoryId: String(formData.get('categoryId') ?? ''),
    cfPlatform: String(formData.get('cfPlatform') ?? ''),
    plannedLaunch: String(formData.get('plannedLaunch') ?? ''),
    goalAmount: Number(formData.get('goalAmount') ?? 0),
    mainImageAlt: String(formData.get('mainImageAlt') ?? ''),
    videoUrl: String(formData.get('videoUrl') ?? ''),
    mode: (formData.get('mode') === 'coop' ? 'coop' : 'solo'),
    story: {
      background: parseStoryField(formData, 'background'),
      progress: parseStoryField(formData, 'progress'),
      schedule: parseStoryField(formData, 'schedule'),
      risks: parseStoryField(formData, 'risks'),
    },
    rewards,
    insiderEmails,
  });

  revalidatePath(`/owner/${projectId}`);
  revalidatePath(`/owner/${projectId}/edit`);
  revalidatePath(`/p/${projectId}`);
  redirect(`/owner/${projectId}`);
}

/** 掲載申請。自動品質チェックを実行し、pass なら自動公開する */
export async function submitForCheckAction(formData: FormData): Promise<void> {
  const projectId = String(formData.get('projectId') ?? '');
  const store = getStore();
  const existing = store.projects.find((p) => p.id === projectId);
  if (!existing) notFound();

  const user = await getAuthedUser();
  if (!user || existing.ownerId !== user.id) notFound();

  runCheckAndListIfPass(store, projectId);
  revalidatePath(`/owner/${projectId}`);
  redirect(`/owner/${projectId}/check`);
}

export interface CreateFormState {
  error?: string;
}

/**
 * プロジェクトの新規作成 → 掲載申請 → 自動品質チェックまで一気に行う。
 */
export async function createProjectAction(
  _prev: CreateFormState,
  formData: FormData,
): Promise<CreateFormState> {
  const user = await getAuthedUser();
  if (!user) return { error: 'ログインが必要です。' };

  const title = String(formData.get('title') ?? '');
  if (!title) return { error: 'タイトルを入力してください。' };

  const rewards = [0, 1, 2].map((i) => ({
    name: String(formData.get(`rn${i}`) ?? ''),
    price: Number(formData.get(`rp${i}`) ?? 0),
    description: String(formData.get(`rd${i}`) ?? ''),
    deliveryMonth: String(formData.get(`rt${i}`) ?? ''),
    plannedQty: formData.get(`rl${i}`) ? Number(formData.get(`rl${i}`)) : null,
  }));

  const store = getStore();
  const project = createProject(store, {
    ownerId: user.id,
    title,
    catchcopy: String(formData.get('catchcopy') ?? ''),
    categoryId: String(formData.get('categoryId') ?? 'living'),
    cfPlatform: String(formData.get('cfPlatform') ?? '未定'),
    plannedLaunch: String(formData.get('plannedLaunch') ?? ''),
    goalAmount: Number(formData.get('goalAmount') ?? 0),
    mainImageAlt: String(formData.get('mainImageAlt') ?? ''),
    videoUrl: String(formData.get('videoUrl') ?? ''),
    mode: (formData.get('mode') === 'coop' ? 'coop' : 'solo'),
    story: {
      background: parseStoryField(formData, 'background'),
      progress: parseStoryField(formData, 'progress'),
      schedule: parseStoryField(formData, 'schedule'),
      risks: parseStoryField(formData, 'risks'),
    },
    rewards,
    agreeTerms: formData.get('terms') === 'on',
    agreeNonbinding: formData.get('a1') === 'on',
  });

  redirect(`/owner/${project.id}/check`);
}
