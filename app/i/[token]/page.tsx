import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import { getProject } from '@/lib/data.ts';
import { formatYen } from '@/lib/metrics.ts';
import { CONSENT_PROJECT_NOTIFY, CONSENT_CATEGORY_NOTIFY } from '@/lib/copy.ts';
import { cancelAction, changeRewardAction, setConsentAction } from '@/app/actions.ts';

/**
 * 登録内容の確認・変更・取消（docs/mvp.md §2.3）
 * ★ パスワードを要求しない。トークンだけで操作できる
 */
export default async function ManagePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const it = getStore().interests.find((i) => i.manageToken === token);
  if (!it) notFound();
  const p = getProject(it.projectId);
  if (!p) notFound();

  if (it.cancelledAt) {
    return (
      <>
        <h1>登録は取り消されています</h1>
        <p className="muted">{p.title}</p>
        <p><Link href="/">新着一覧へ</Link></p>
      </>
    );
  }

  return (
    <>
      <h1>登録内容</h1>
      <p className="muted small">{p.title}</p>

      <div className="card">
        <p className="small" style={{ margin: 0 }}>メールアドレス：{it.email}</p>
        <p className="small" style={{ margin: '5px 0 0' }}>
          登録日：{it.createdAt.slice(0, 10)}／状態：{it.verifiedAt ? '認証済み' : '未認証'}
        </p>
      </div>

      {it.kind === 'intent' && (
        <>
          <h2>希望するリターンの変更</h2>
          {p.rewards.filter((r) => !r.archivedAt).map((r) => (
            <form action={changeRewardAction} key={r.id}>
              <input type="hidden" name="manageToken" value={it.manageToken} />
              <input type="hidden" name="rewardId" value={r.id} />
              <div
                className="rw"
                style={it.rewardId === r.id ? { borderColor: 'var(--accent)' } : undefined}
              >
                <div className="rw-h">
                  <span className="rw-p">{formatYen(r.price)} 円</span>
                  <span className="rw-n">{r.name}</span>
                </div>
                {it.rewardId === r.id ? (
                  <p className="tiny muted" style={{ margin: '8px 0 0' }}>選択中</p>
                ) : (
                  <button className="btn sm sec" type="submit" style={{ marginTop: 8 }}>
                    これに変更する
                  </button>
                )}
              </div>
            </form>
          ))}
        </>
      )}

      <h2>お知らせの設定</h2>
      <div className="card">
        <form action={setConsentAction}>
          <input type="hidden" name="manageToken" value={it.manageToken} />
          <input type="hidden" name="key" value="consentProjectNotify" />
          <label className="chk">
            <input type="checkbox" name="value" defaultChecked={it.consentProjectNotify} />
            <span>{CONSENT_PROJECT_NOTIFY}</span>
          </label>
          <button className="btn sm ghost" type="submit">保存</button>
        </form>
        <form action={setConsentAction} style={{ marginTop: 12 }}>
          <input type="hidden" name="manageToken" value={it.manageToken} />
          <input type="hidden" name="key" value="consentCategoryNotify" />
          <label className="chk">
            <input type="checkbox" name="value" defaultChecked={it.consentCategoryNotify} />
            <span>{CONSENT_CATEGORY_NOTIFY}</span>
          </label>
          <button className="btn sm ghost" type="submit">保存</button>
        </form>
      </div>

      <h2>登録の取り消し</h2>
      <p className="small muted">取り消すと集計から除かれ、以降のお知らせも届かなくなります。</p>
      <form action={cancelAction}>
        <input type="hidden" name="manageToken" value={it.manageToken} />
        <button className="btn ghost" type="submit">この登録を取り消す</button>
      </form>
    </>
  );
}
