'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { signupAction, type AuthFormState } from './actions.ts';

export default function SignupForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signupAction, {});

  if (state.confirmEmailSent) {
    return (
      <div className="card ok">
        <p style={{ margin: 0 }}>
          確認メールを送信しました。メール内のリンクを開くとログインできるようになります。
        </p>
      </div>
    );
  }

  return (
    <form action={action}>
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      <label className="f" htmlFor="displayName">表示名</label>
      <input type="text" id="displayName" name="displayName" required />

      <label className="f" htmlFor="email">メールアドレス（ログインに使用）</label>
      <input type="email" id="email" name="email" required autoComplete="email" />

      <label className="f" htmlFor="contactEmail">連絡先メールアドレス（任意・未入力ならログイン用と同じ）</label>
      <input type="email" id="contactEmail" name="contactEmail" autoComplete="email" />

      <label className="f" htmlFor="password">パスワード（6文字以上）</label>
      <input type="password" id="password" name="password" required minLength={6} autoComplete="new-password" />

      <label className="f" htmlFor="executorType">タイプ（任意）</label>
      <select id="executorType" name="executorType" defaultValue="">
        <option value="">未選択</option>
        <option value="A">A：既存のSNS・顧客・知人ネットワークがある</option>
        <option value="B">B：自力で連れてこられる閲覧者がほぼいない</option>
      </select>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>{pending ? '登録中…' : 'アカウント作成'}</button>
      </div>

      <p className="tiny muted" style={{ marginTop: 14 }}>
        すでにアカウントをお持ちの方は<Link href="/login">ログイン</Link>
      </p>
    </form>
  );
}
