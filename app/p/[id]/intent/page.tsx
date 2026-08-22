import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data.ts';
import RegisterForm from './RegisterForm.tsx';
import Steps from '@/app/Steps.tsx';

export default async function IntentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = getProject(id);
  if (!p || p.status !== 'listed') notFound();
  return (
    <>
      <Steps current={1} />
      <h1>支援意向の登録</h1>
      <p className="muted small">{p.title}</p>
      <RegisterForm project={p} kind="intent" />
    </>
  );
}
