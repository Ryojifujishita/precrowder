import LoginForm from '../LoginForm.tsx';

export const metadata = { title: 'ログイン' };

export default function LoginPage() {
  return (
    <>
      <h1>実行者ログイン</h1>
      <p className="muted small">
        支援を検討している方のログインは不要です。パスワードレスで登録内容を確認できます。
      </p>
      <LoginForm />
    </>
  );
}
