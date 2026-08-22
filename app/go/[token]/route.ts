import { NextResponse } from 'next/server';
import { getStore, recordTransition } from '@/lib/store.ts';
import { getProject } from '@/lib/data.ts';

/**
 * CF遷移の計測（docs/phase1a/screens.md §4.6）
 *
 * 1. cfTransitionAt を記録する（★ 2回目以降は上書きしない）
 * 2. 本番CFのURLへリダイレクトする
 *
 * 同じ方が複数回クリックしても1人として数える。
 * 指標は人数と遷移率であり、クリック数ではない（docs/metrics.md §2.1）。
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const store = getStore();
  const result = recordTransition(store, token);
  if (!result) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }

  const p = getProject(result.delivery.projectId);
  const dest = p?.cfUrl || `/p/${result.delivery.projectId}`;
  const base = process.env.SITE_URL ?? 'http://localhost:3000';
  return NextResponse.redirect(new URL(dest, base), 302);
}
