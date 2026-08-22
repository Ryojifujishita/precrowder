'use client';

import { useActionState } from 'react';
import { updateProfileAction, type ProfileFormState } from '@/app/(auth)/actions.ts';

interface Profile {
  displayName: string;
  contactEmail: string;
  executorType: 'A' | 'B' | null;
}

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState<ProfileFormState, FormData>(updateProfileAction, {});

  return (
    <form action={action}>
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}
      {state.ok && <div className="card ok" style={{ marginBottom: 14 }}><p style={{ margin: 0 }}>保存しました。</p></div>}

      <label className="f" htmlFor="displayName">表示名</label>
      <input type="text" id="displayName" name="displayName" defaultValue={profile.displayName} required />

      <label className="f" htmlFor="contactEmail">連絡先メールアドレス</label>
      <input type="email" id="contactEmail" name="contactEmail" defaultValue={profile.contactEmail} required />

      <label className="f" htmlFor="executorType">タイプ</label>
      <select id="executorType" name="executorType" defaultValue={profile.executorType ?? ''}>
        <option value="">未選択</option>
        <option value="A">A：既存のSNS・顧客・知人ネットワークがある</option>
        <option value="B">B：自力で連れてこられる閲覧者がほぼいない</option>
      </select>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>{pending ? '保存中…' : '保存する'}</button>
      </div>
    </form>
  );
}
