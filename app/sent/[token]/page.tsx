import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import { getProject } from '@/lib/data.ts';
import { formatYen } from '@/lib/metrics.ts';
import { CONSENT_ITEMS } from '@/lib/copy.ts';
import Steps from '@/app/Steps.tsx';

/** 確認メール送信完了。開発中は模擬メールボックスを表示する */
export default async function SentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const it = store.interests.find((i) => i.manageToken === token);
  if (!it) notFound();
  const p = getProject(it.projectId);
  if (!p) notFound();
  const r = p.rewards.find((x) => x.id === it.rewardId);

  return (
    <>
      <Steps current={4} />
      <h1>確認メールをお送りしました</h1>
      <p>下のメールに記載のリンクを押していただくと、登録が完了します。</p>

      <div className="mailbox">
        <h3>📧 模擬メールボックス（開発中。実際には送信されません）</h3>
        <pre>{`件名：【ご確認】${p.title} の登録内容の確認

このたびは ${p.title} にご関心をお寄せいただき、ありがとうございます。

以下の内容で受け付けました。下のリンクを押していただくと登録が完了します。
${r ? `\n  希望するリターン：${r.name}（${formatYen(r.price)}円）` : ''}
  メールアドレス：${it.email}

■ 改めてのご確認
${CONSENT_ITEMS.map((t) => `・${t.replace(/を理解しました$/, '')}`).join('\n')}
・本番のクラウドファンディングが公開されたら、このメールアドレスへお知らせをお送りします`}</pre>
        <Link className="btn" href={`/verify/${it.manageToken}`}>
          ▼ こちらを押して登録を完了する
        </Link>
      </div>

      <p className="tiny muted">※ 認証リンクを押していない登録は、集計に含まれません。</p>
    </>
  );
}
