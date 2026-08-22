'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { loginAction, type AuthFormState } from './actions.ts';

export default function LoginForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(loginAction, {});

  return (
    <form action={action}>
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      <label className="f" htmlFor="email">メールアドレス</label>
      <input type="email" id="email" name="email" required autoComplete="email" />

      <label className="f" htmlFor="password">パスワード</label>
      <input type="password" id="password" name="password" required autoComplete="current-password" />

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>{pending ? 'ログイン中…' : 'ログイン'}</button>
      </div>

      <p className="tiny muted" style={{ marginTop: 14 }}>
        アカウントをお持ちでない方は<Link href="/signup">新規登録</Link>
      </p>
    </form>
  );
}
