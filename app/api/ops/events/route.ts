import { NextResponse, type NextRequest } from 'next/server';
import { getStore } from '@/lib/store.ts';
import { getAuthedUser } from '@/lib/supabase/server.ts';
import type { OperationEventType, OperationLog } from '@/lib/types.ts';

/**
 * AIエージェント向け運用ログAPI。
 *
 * ★ 支援者側個票（interests、メールアドレス等）は一切含めない
 *   （lib/copy.ts の「メールアドレスを実行者へ渡さない」方針と同じ思想）。
 * ★ 認証はセッションCookie（実行者本人）のみ。APIキー方式は将来の拡張ポイント。
 */

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

function sortKey(l: OperationLog): string {
  return `${l.occurredAt}|${l.id}`;
}

export async function GET(request: NextRequest) {
  const user = await getAuthedUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const url = new URL(request.url);
  const projectId = url.searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'projectId is required' }, { status: 400 });

  const store = getStore();
  const project = store.projects.find((p) => p.id === projectId);
  // 存在しない案件と他人の案件を区別しない（他人の案件IDの存在を推測させないため）
  if (!project || project.ownerId !== user.id) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const eventType = url.searchParams.get('eventType') as OperationEventType | null;
  const since = url.searchParams.get('since');
  const until = url.searchParams.get('until');
  const cursor = url.searchParams.get('cursor');
  const limitParam = Number(url.searchParams.get('limit'));
  const limit = Number.isFinite(limitParam) && limitParam > 0
    ? Math.min(limitParam, MAX_LIMIT)
    : DEFAULT_LIMIT;

  let logs = store.operationLogs.filter((l) => l.projectId === projectId);
  if (eventType) logs = logs.filter((l) => l.eventType === eventType);
  if (since) logs = logs.filter((l) => l.occurredAt >= since);
  if (until) logs = logs.filter((l) => l.occurredAt <= until);

  logs = logs.slice().sort((a, b) => sortKey(b).localeCompare(sortKey(a)));

  if (cursor) {
    logs = logs.filter((l) => sortKey(l).localeCompare(cursor) < 0);
  }

  const page = logs.slice(0, limit);
  const hasMore = logs.length > limit;
  const nextCursor = hasMore ? sortKey(page[page.length - 1]) : null;

  return NextResponse.json({
    events: page.map((l) => ({
      id: l.id, projectId: l.projectId, eventType: l.eventType,
      detail: l.detail, occurredAt: l.occurredAt,
    })),
    nextCursor,
    hasMore,
  });
}
