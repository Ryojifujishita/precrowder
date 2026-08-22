import 'server-only';

import { cache } from 'react';
import { createClient as createSupabaseClient, type User } from '@supabase/supabase-js';
import { createServerClient as createSsrServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, getSecretKey, isSupabaseConfigured } from './env.ts';

/**
 * サーバー用クライアント。
 *
 * ★ secret key を使う処理は、例外なくサーバー側で行う
 *   （docs/phase1a/architecture.md §3）。
 *
 * 対象：支援意向の登録／メール認証／登録の変更・取消／計測イベントの記録／通知の送信
 */
export function createServiceClient() {
  const key = getSecretKey();
  if (!SUPABASE_URL || !key) {
    throw new Error('SUPABASE_URL / SUPABASE_SECRET_KEY が未設定です。');
  }
  return createSupabaseClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** 読み取り専用。publishable key を使うサーバー側クライアント */
export function createAnonClient() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase が未設定です。.env.local を確認してください。');
  }
  return createSupabaseClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
}

/**
 * 実行者ログイン用。Cookie経由でユーザーセッションを読み書きする。
 *
 * ★ 支援者側（interests まわり）は引き続き createServiceClient / createAnonClient を使う。
 *   このクライアントは実行者Auth専用（docs/phase1a/architecture.md への追記予定）。
 *
 * Server Component から呼ぶ場合、Cookie の書き込み（トークンリフレッシュ）は
 * 例外を投げずに無視される（Next.js の制約）。実際の書き込みは
 * Server Action / Route Handler / middleware から呼んだときだけ有効。
 */
export async function createServerClient() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase が未設定です。.env.local を確認してください。');
  }
  const cookieStore = await cookies();
  return createSsrServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component から呼ばれた場合は無視してよい（middleware がリフレッシュを担う）
        }
      },
    },
  });
}

/**
 * ログイン中の実行者を取得する。1リクエスト内では `cache()` でメモ化されるため、
 * layout とページの両方から呼んでもネットワーク呼び出しは1回で済む。
 */
export const getAuthedUser = cache(async (): Promise<User | null> => {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

export { isSupabaseConfigured };
