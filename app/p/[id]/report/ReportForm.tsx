'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { reportAction, type ReportFormState } from '@/app/actions.ts';

const REASONS = [
  'スパム・宣伝目的の投稿である',
  '危険な外部リンクが含まれている',
  '他者への攻撃・差別・嫌がらせが含まれている',
  '個人情報が不適切に掲載されている',
  '明らかに違法な商品である',
  '販売サイトや本番クラウドファンディングと誤認させる表現がある',
  '第三者の権利を侵害している',
  'その他',
];

export default function ReportForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(reportAction, {});

  if (state.done) {
    return (
      <div className="card ok">
        <p style={{ margin: 0 }}>通報を受け付けました。運営が内容を確認します。</p>
        <div className="row"><Link className="btn ghost" href={`/p/${projectId}`}>プロジェクトへ戻る</Link></div>
      </div>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="projectId" value={projectId} />
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      <label className="f" htmlFor="reason">通報の理由</label>
      <select id="reason" name="reason" defaultValue={REASONS[0]}>
        {REASONS.map((r) => <option key={r}>{r}</option>)}
      </select>

      <label className="f" htmlFor="detail">詳細（任意）</label>
      <textarea id="detail" name="detail" rows={4} />

      <label className="f" htmlFor="email">ご連絡先（任意）</label>
      <input type="email" id="email" name="email" />

      <p className="hint">
        運営が内容を確認し、必要に応じて掲載を停止します。
        掲載者は結果に対して異議を申し立てることができます。
      </p>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>{pending ? '送信中…' : '通報する'}</button>
        <Link className="btn ghost" href={`/p/${projectId}`}>戻る</Link>
      </div>
    </form>
  );
}
