import { CATEGORIES } from '@/lib/data.ts';
import CreateForm from './CreateForm.tsx';

export const metadata = { title: 'プロジェクトを作る' };

export default function NewProjectPage() {
  return (
    <>
      <h1>プロジェクトを作る</h1>
      <p className="muted small">本番のクラウドファンディングページへ流用できる形で入力します。</p>
      <CreateForm categories={CATEGORIES} />
    </>
  );
}
