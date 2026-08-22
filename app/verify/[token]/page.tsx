import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore, verify, recordImpression } from '@/lib/store.ts';
import { categoryName } from '@/lib/data.ts';
import { relatedProjectsFrom } from '@/lib/related.ts';
import { formatYen } from '@/lib/metrics.ts';
import Steps from '@/app/Steps.tsx';

/**
 * メール認証 → 登録完了（docs/phase1a/screens.md §4.4）
 *
 * ★ 関連案件はここ（登録完了後）にのみ表示する。H6・H12の計測面。
 *   A/Bの対象外で、協力モードなら常に表示する（docs/validation-plan.md §3.1）
 */
export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const it = verify(store, token);
  if (!it) notFound();
  const p = store.projects.find((x) => x.id === it.projectId);
  if (!p) notFound();
  const r = p.rewards.find((x) => x.id === it.rewardId);
  // 登録完了画面はA/B対象外。協力モードなら常に表示する（docs/validation-plan.md §3.1）
  const related = relatedProjectsFrom(store, p.id);
  for (const x of related) recordImpression(store, x.id, 'completion_screen');

  return (
    <>
      <Steps current={5} />
      <h1>登録が完了しました</h1>

      <div className="card ok">
        <p style={{ margin: 0 }}><strong>{p.title}</strong></p>
        {r ? (
          <p className="small" style={{ margin: '5px 0 0' }}>
            {r.name}（{formatYen(r.price)}円）
          </p>
        ) : (
          <p className="small muted" style={{ margin: '5px 0 0' }}>公開のお知らせのみ受け取ります</p>
        )}
        <p className="small muted" style={{ margin: '9px 0 0' }}>
          本番公開時に {it.email} へお知らせをお送りします。
          <br />
          カテゴリ通知：{it.consentCategoryNotify ? '受け取る' : '受け取らない'}
        </p>
      </div>

      <p className="small">この登録に購入義務はありません。いつでも変更・取り消しができます。</p>

      <div className="row">
        <Link className="btn sec" href={`/i/${it.manageToken}`}>登録内容を確認・変更する</Link>
        <Link className="btn ghost" href={`/p/${p.id}`}>プロジェクトへ戻る</Link>
      </div>

      {related.length > 0 && (
        <section className="related">
          <h2 style={{ border: 0, marginBottom: 5 }}>こちらのプロジェクトもいかがですか</h2>
          <p className="tiny muted">同じカテゴリで、まもなく公開を予定しているプロジェクトです。</p>
          <div className="grid">
            {related.map((x) => (
              <Link key={x.id} href={`/p/${x.id}`} className="pcard">
                <div className="ph">サムネイル</div>
                <div className="pcard-b">
                  <p className="pcard-t">{x.title}</p>
                  <p className="tiny muted">{categoryName(x.categoryId)}</p>
                </div>
              </Link>
            ))}
          </div>
          <p className="tiny muted" style={{ marginTop: 11 }}>
            ※ この枠は登録完了後にのみ表示されます。元の登録を妨げない位置です。
          </p>
        </section>
      )}
    </>
  );
}
