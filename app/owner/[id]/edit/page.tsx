import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import { CATEGORIES } from '@/lib/data.ts';
import EditForm from './EditForm.tsx';

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = getStore().projects.find((x) => x.id === id);
  if (!p) notFound();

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
