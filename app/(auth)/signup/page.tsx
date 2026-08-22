import SignupForm from '../SignupForm.tsx';

export const metadata = { title: '実行者アカウント作成' };

export default function SignupPage() {
  return (
    <>
      <h1>実行者アカウント作成</h1>
      <p className="muted small">
        プロジェクトを掲載したい方向けのアカウントです。支援者側の登録にアカウントは不要です。
      </p>
      <SignupForm />
    </>
  );
}
