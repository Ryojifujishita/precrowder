/**
 * 環境変数の読み取り。
 *
 * ★ SUPABASE_SECRET_KEY をこのファイル以外から読まない。
 * ★ NEXT_PUBLIC_ が付いた変数はブラウザに露出する。secret key には付けない。
 *   （docs/phase1a/architecture.md §5）
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** Supabase が設定済みかどうか。未設定ならモックデータで動く */
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

/** サーバー限定。クライアントから import しないこと */
export function getSecretKey(): string {
  if (typeof window !== 'undefined') {
    throw new Error('SUPABASE_SECRET_KEY をブラウザ側で読もうとしました');
  }
  return process.env.SUPABASE_SECRET_KEY ?? '';
}
