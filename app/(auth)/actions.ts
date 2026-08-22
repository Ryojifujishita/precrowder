'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createServerClient, createServiceClient } from '@/lib/supabase/server.ts';

/**
 * 実行者向けAuth（メール+パスワード）。
 *
 * ★ 支援者側（パスワードレス、メール認証トークンのみ）とは完全に独立。
 *   ここでの Auth は実行者アカウントにのみ関わる。
 */

export interface AuthFormState {
  error?: string;
  /** サインアップ直後、メール確認が必要でまだログインできない場合 */
  confirmEmailSent?: boolean;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'メールアドレスまたはパスワードが違います。',
  user_already_exists: 'このメールアドレスは既に登録されています。',
  weak_password: 'パスワードは6文字以上にしてください。',
};

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return AUTH_ERROR_MESSAGES.invalid_credentials;
  if (lower.includes('already registered') || lower.includes('already exists')) {
    return AUTH_ERROR_MESSAGES.user_already_exists;
  }
  if (lower.includes('rate limit')) {
    return 'メール送信の回数制限に達しました。しばらく時間を置いてから再度お試しください。';
  }
  if (lower.includes('password')) return AUTH_ERROR_MESSAGES.weak_password;
  return 'エラーが発生しました。しばらくしてから再度お試しください。';
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  if (!email || !password) return { error: 'メールアドレスとパスワードを入力してください。' };

  const supabase = await createServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: translateAuthError(error.message) };

  revalidatePath('/owner');
  redirect('/owner');
}

export async function signupAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const displayName = String(formData.get('displayName') ?? '');
  const contactEmail = String(formData.get('contactEmail') ?? email);
  const executorType = formData.get('executorType');

  if (!email || !password) return { error: 'メールアドレスとパスワードを入力してください。' };
  if (!displayName) return { error: '表示名を入力してください。' };
  if (password.length < 6) return { error: AUTH_ERROR_MESSAGES.weak_password };

  const supabase = await createServerClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { error: translateAuthError(error.message) };
  if (!data.user) return { error: 'アカウントを作成できませんでした。' };

  // profiles への insert は service client で行う。
  // メール確認が有効な設定では signUp 直後に session が確立しないため、
  // RLS（profiles_self: id = auth.uid()）を通す anon セッションが無い状態でも
  // 確実にプロフィールを作成できるようにする。
  const { error: profileError } = await createServiceClient().from('profiles').insert({
    id: data.user.id,
    display_name: displayName,
    contact_email: contactEmail,
    executor_type: executorType === 'A' || executorType === 'B' ? executorType : null,
  });
  if (profileError) return { error: 'プロフィールの作成に失敗しました。' };

  if (!data.session) {
    // メール確認が有効な設定。確認が済むまでログインできない。
    return { confirmEmailSent: true };
  }

  revalidatePath('/owner');
  redirect('/owner');
}

export interface ProfileFormState {
  error?: string;
  ok?: boolean;
}

/** マイページのプロフィール編集。RLS の profiles_self（id = auth.uid()）で本人以外は書けない。 */
export async function updateProfileAction(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'ログインが必要です。' };

  const displayName = String(formData.get('displayName') ?? '');
  const contactEmail = String(formData.get('contactEmail') ?? '');
  const executorType = formData.get('executorType');
  if (!displayName || !contactEmail) return { error: '表示名と連絡先メールアドレスを入力してください。' };

  const { error } = await supabase.from('profiles').update({
    display_name: displayName,
    contact_email: contactEmail,
    executor_type: executorType === 'A' || executorType === 'B' ? executorType : null,
  }).eq('id', user.id);
  if (error) return { error: '更新に失敗しました。' };

  revalidatePath('/owner/me');
  return { ok: true };
}

export async function logoutAction(): Promise<void> {
  const supabase = await createServerClient();
  await supabase.auth.signOut();
  revalidatePath('/', 'layout');
  redirect('/login');
}
