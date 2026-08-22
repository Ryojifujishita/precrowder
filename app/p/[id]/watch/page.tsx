import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data.ts';
import RegisterForm from '../intent/RegisterForm.tsx';
import Steps from '@/app/Steps.tsx';

export default async function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = getProject(id);
  if (!p || p.status !== 'listed') notFound();
  return (
    <>
      <Steps current={1} />
      <h1>「気になる」の登録</h1>
      <p className="muted small">{p.title}</p>
      <RegisterForm project={p} kind="watch" />
    </>
  );
}
