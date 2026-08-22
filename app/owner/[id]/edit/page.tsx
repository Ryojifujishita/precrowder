import Link from 'next/link';
import { CATEGORIES } from '@/lib/data.ts';
import EditForm from './EditForm.tsx';
import { requireOwnedProject } from '@/lib/owner-guard.ts';

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { project: p } = await requireOwnedProject(id);

  return (
    <>
      <h1>プロジェクトの編集</h1>
      <p className="muted small">{p.title}</p>
      <EditForm project={p} categories={CATEGORIES} />
      <p className="tiny" style={{ marginTop: 14 }}>
        <Link href={`/owner/${p.id}`}>ダッシュボードへ戻る</Link>
      </p>
    </>
  );
}
