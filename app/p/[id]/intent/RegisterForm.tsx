'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { registerAction, type FormState } from '@/app/actions.ts';
import {
  CONSENT_ITEMS, CONSENT_PROJECT_NOTIFY, CONSENT_CATEGORY_NOTIFY, REWARD_LIMIT_NOTE, REWARD_PICK_NOTE,
} from '@/lib/copy.ts';
import type { Project } from '@/lib/types.ts';
import { formatYen } from '@/lib/metrics.ts';

/**
 * 支援意向登録／「気になる」登録のフォーム。
 *
 * ★ 同意チェックは目的ごとに分ける。1つにまとめない（docs/risks.md §1.2）
 * ★ カテゴリ通知は任意。defaultChecked を付けない
 * ★ パスワード・ユーザー名・プロフィール・住所・電話番号・SNS連携を要求しない
 *   （docs/mvp.md §2.2）
 */
export default function RegisterForm({
  project, kind,
}: {
  project: Project;
  kind: 'intent' | 'watch';
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const isIntent = kind === 'intent';
  const rewards = project.rewards.filter((r) => !r.archivedAt);

  return (
    <form action={action}>
      <input type="hidden" name="projectId" value={project.id} />
      <input type="hidden" name="kind" value={kind} />

      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      {isIntent && (
        <>
          <h2>1. 希望するリターン</h2>
          <p className="small muted">{REWARD_PICK_NOTE}</p>
          {rewards.map((r) => (
            <label className="rw" key={r.id} style={{ display: 'block', cursor: 'pointer' }}>
              <input type="radio" name="rewardId" value={r.id} style={{ width: 'auto', marginRight: 8 }} />
              <span className="rw-p">{formatYen(r.price)} 円</span>{' '}
              <span className="rw-n">{r.name}</span>
              <div className="rw-m">{r.description}</div>
              <div className="rw-m">
                提供予定：{r.deliveryMonth}
                {r.plannedQty ? `／予定数量：${r.plannedQty}` : ''}
              </div>
              {r.plannedQty != null && <p className="rw-lim">{REWARD_LIMIT_NOTE}</p>}
            </label>
          ))}
        </>
      )}

      <h2>{isIntent ? '2' : '1'}. メールアドレス</h2>
      <input type="email" name="email" required placeholder="you@example.com" />
      <p className="hint">
        本番公開時のお知らせをこのアドレスへお送りします。
        <strong>プロジェクト作成者へお渡しすることはありません。</strong>
      </p>

      <h2>{isIntent ? '3' : '2'}. 内容の確認</h2>
      <div className="card">
        {CONSENT_ITEMS.map((t, i) => (
          <label className="chk" key={t}>
            <input type="checkbox" name={`ack${i}`} required />
            <span>{t}</span>
          </label>
        ))}
      </div>

      <h3>お知らせの受け取り</h3>
      <div className="card">
        <label className="chk">
          <input type="checkbox" name="consentProject" required defaultChecked />
          <span><span className="opt-tag">必須</span>{CONSENT_PROJECT_NOTIFY}</span>
        </label>
        {/* 任意。初期状態でチェックしない（docs/legal/consent-copy.md §1.3） */}
        <label className="chk">
          <input type="checkbox" name="consentCategory" />
          <span><span className="opt-tag">任意</span>{CONSENT_CATEGORY_NOTIFY}</span>
        </label>
        <p className="hint" style={{ marginTop: 9 }}>
          この2つは目的が異なるため、別々に同意をいただいています。任意の側は初期状態でチェックされていません。
        </p>
      </div>

      <label className="f" htmlFor="source">どこでこのページを知りましたか</label>
      <select id="source" name="source" defaultValue="search_other">
        <option value="owner">実行者のSNS・お知らせから</option>
        <option value="shared_audience">このサイトの他のページから</option>
        <option value="search_other">検索・その他</option>
      </select>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? '送信中…' : '確認メールを送る'}
        </button>
        <Link className="btn ghost" href={`/p/${project.id}`}>戻る</Link>
      </div>
      <p className="tiny muted" style={{ marginTop: 13 }}>
        ご入力いただいたメールアドレスは、上記の目的の範囲でのみ利用します。詳細は
        <Link href="/privacy">プライバシーポリシー</Link>をご確認ください。
      </p>
    </form>
  );
}
