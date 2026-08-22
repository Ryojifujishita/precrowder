import 'server-only';

import { createClient as createSupabaseClient } from '@supabase/supabase-js';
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

export { isSupabaseConfigured };
