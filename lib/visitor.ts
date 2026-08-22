import 'server-only';
import { cookies } from 'next/headers';

/**
 * 訪問者キー（docs/project-page-spec.md §5.3）
 *
 * H8 のA/B割当を訪問者単位で固定するために使う。
 * Cookie が読めない場合（初回リクエストなど）はランダムなキーを返すのみで、
 * 次回以降の固定はできない。本番実装では Set-Cookie で確実に払い出す。
 */
const COOKIE_NAME = 'pl_visitor';

export async function getOrCreateVisitorKey(): Promise<string> {
  const store = await cookies();
  const existing = store.get(COOKIE_NAME)?.value;
  if (existing) return existing;

  const key = `v-${crypto.randomUUID()}`;
  try {
    store.set(COOKIE_NAME, key, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  } catch {
    // Server Component からは Cookie を書けない（Next.js の制約）。
    // その場合は Server Action / Route Handler 側で改めて発行する。
  }
  return key;
}
