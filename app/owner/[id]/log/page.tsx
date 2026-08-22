import Link from 'next/link';
import { requireOwnedProject } from '@/lib/owner-guard.ts';
import { OPERATION_EVENT_LABELS } from '@/lib/copy.ts';

export const metadata = { title: '運用ログ' };

/**
 * 実行者の操作履歴（時系列・人間向け）。
 * 同じデータを AI エージェント向けには /api/ops/events で提供する（docs/phase1a への追記予定）。
 */
export default async function OperationLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, project: p } = await requireOwnedProject(id);

  const logs = store.operationLogs
    .filter((l) => l.projectId === id)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  return (
    <>
      <h1>運用ログ</h1>
      <p className="muted small">{p.title}</p>

      {logs.length === 0 ? (
        <p className="muted">まだ記録がありません。</p>
      ) : (
        logs.map((l) => (
          <div className="card" key={l.id}>
            <p style={{ margin: 0 }}>
              <strong>{OPERATION_EVENT_LABELS[l.eventType] ?? l.eventType}</strong>
              <span className="tiny muted" style={{ marginLeft: 10 }}>{l.occurredAt}</span>
            </p>
            {Array.isArray(l.detail.failedItems) && l.detail.failedItems.length > 0 && (
              <ul className="small" style={{ marginTop: 8 }}>
                {(l.detail.failedItems as string[]).map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </div>
        ))
      )}

      <div className="row" style={{ marginTop: 14 }}>
        <Link className="btn ghost" href={`/owner/${p.id}`}>戻る</Link>
      </div>
    </>
  );
}
