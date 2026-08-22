import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import { getProject } from '@/lib/data.ts';
import { formatYen } from '@/lib/metrics.ts';
import { reconfirmAction } from '@/app/actions.ts';

/**
 * 公開直前の再確認（Phase 0B）
 * ★ ここで「引き続き受け取る」を押した人数が、公開後24時間の遷移率の母数になる
 *   （docs/metrics.md §2.1）
 */
export default async function ReconfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const store = getStore();
  const it = store.interests.find((i) => i.manageToken === token);
  if (!it) notFound();
  const d = store.deliveries.find((x) => x.interestId === it.id);
  const p = getProject(it.projectId);
  if (!p || !d) notFound();
  const r = p.rewards.find((x) => x.id === it.rewardId);

  return (
    <>
      <h1>まもなく公開されます</h1>
      <p className="muted small">{p.title}</p>

      <div className="card">
        <p style={{ margin: 0 }}>ご登録時に選んでいただいた内容</p>
        <p className="small" style={{ margin: '6px 0 0' }}>
          {r ? `${r.name}（${formatYen(r.price)}円）` : '公開のお知らせのみ'}
        </p>
      </div>

      {d.reconfirmRespondedAt ? (
        <div className="card ok">
          <p style={{ margin: 0 }}>引き続きお知らせを受け取る設定になっています。</p>
        </div>
      ) : d.unsubscribedAt ? (
        <div className="card">
          <p style={{ margin: 0 }}>お知らせの配信を停止しました。</p>
        </div>
      ) : (
        <>
          <div className="row">
            <form action={reconfirmAction} style={{ flex: '1 1 190px' }}>
              <input type="hidden" name="manageToken" value={token} />
              <input type="hidden" name="keep" value="1" />
              <button className="btn" type="submit" style={{ width: '100%' }}>
                引き続き公開のお知らせを受け取る
              </button>
            </form>
            <form action={reconfirmAction} style={{ flex: '1 1 190px' }}>
              <input type="hidden" name="manageToken" value={token} />
              <input type="hidden" name="keep" value="0" />
              <button className="btn ghost" type="submit" style={{ width: '100%' }}>
                お知らせは不要になった
              </button>
            </form>
          </div>
          <p className="tiny muted" style={{ marginTop: 11 }}>
            どちらも押されない場合も、公開時のお知らせは1通お送りします。
          </p>
        </>
      )}

      <p className="tiny muted" style={{ marginTop: 16 }}>
        ※ ここで「引き続き受け取る」を押した人数が、公開後24時間の遷移率の母数になります。
      </p>
    </>
  );
}
