'use client';

import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isSupabaseConfigured } from './env.ts';

/**
 * ブラウザ用クライアント（publishable key）。
 *
 * これで読めるのは、RLS で公開が許可されたものだけ。
 * interests / notification_deliveries などはポリシーを作らないため
 * ここからは1行も見えない（docs/phase1a/rls.md §2）。
 */
export function createClient() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase が未設定です。.env.local を確認してください。');
  }
  return createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
}
