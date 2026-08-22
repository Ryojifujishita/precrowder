import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data.ts';
import ReportForm from './ReportForm.tsx';

/** 通報（docs/mvp.md §1.8） */
export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = getProject(id);
  if (!p) notFound();

  return (
    <>
      <h1>プロジェクトの通報</h1>
      <p className="muted small">{p.title}</p>
      <ReportForm projectId={p.id} />
    </>
  );
}
