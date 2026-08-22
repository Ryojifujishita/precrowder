'use client';

import { useActionState } from 'react';
import { createProjectAction, type CreateFormState } from '@/app/actions.ts';
import { REWARD_LIMIT_NOTE, OWNER_CONSENT_ITEMS } from '@/lib/copy.ts';
import { createDefaultStory } from '@/lib/richtext.ts';
import type { Category } from '@/lib/types.ts';
import StoryEditor from '../_components/StoryEditor.tsx';

const PLATFORMS = ['未定', 'Makuake', 'CAMPFIRE', 'GREEN FUNDING'];

/**
 * プロジェクト作成フォーム。
 * ★ 認証は未実装。開発中は固定の仮オーナーIDで作成される（app/actions.ts 参照）。
 */
export default function CreateForm({ categories }: { categories: Category[] }) {
  const [state, action, pending] = useActionState<CreateFormState, FormData>(createProjectAction, {});

  return (
    <form action={action}>
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      <label className="f">タイトル（40文字以内）</label>
      <input type="text" name="title" maxLength={40} required />

      <label className="f">キャッチコピー（100文字以内）</label>
      <input type="text" name="catchcopy" maxLength={100} required />

      <label className="f">カテゴリ</label>
      <select name="categoryId" defaultValue={categories[0]?.id}>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.nameJa}</option>)}
      </select>

      <label className="f">想定プラットフォーム</label>
      <select name="cfPlatform" defaultValue={PLATFORMS[0]}>
        {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
      </select>

      <label className="f">想定公開時期（YYYY年M月）</label>
      <input type="text" name="plannedLaunch" required placeholder="2027年2月" />

      <label className="f">目標金額（円）</label>
      <input type="number" name="goalAmount" required min={1} />

      <label className="f">メイン画像の説明（開発中は文字で代用）</label>
      <input type="text" name="mainImageAlt" required placeholder="組み立てた状態を正面から" />

      <label className="f">動画URL（任意・外部URLのみ）</label>
      <input type="url" name="videoUrl" placeholder="https://..." />

      <h2>開発ストーリー</h2>
      <p className="small muted">各セクション100文字以上。本番CFページへそのまま流用できる粒度で書いてください。</p>
      <StoryEditor name="background" label="なぜ作るのか" initialContent={createDefaultStory('background')} />
      <StoryEditor name="progress" label="現在の進捗" initialContent={createDefaultStory('progress')} />
      <StoryEditor name="schedule" label="これからのスケジュール" initialContent={createDefaultStory('schedule')} />
      <StoryEditor name="risks" label="リスクと課題" initialContent={createDefaultStory('risks')} />

      <h2>リターン</h2>
      {[0, 1, 2].map((i) => (
        <div className="card" key={i}>
          <label className="f">リターン名 {i + 1}</label>
          <input type="text" name={`rn${i}`} required={i === 0} />
          <label className="f">価格（円）</label>
          <input type="number" name={`rp${i}`} min={1} required={i === 0} />
          <label className="f">内容</label>
          <input type="text" name={`rd${i}`} />
          <label className="f">提供予定時期（YYYY年M月）</label>
          <input type="text" name={`rt${i}`} placeholder="2027年6月" />
          <label className="f">予定数量（任意）</label>
          <input type="number" name={`rl${i}`} min={1} />
          <p className="hint">{REWARD_LIMIT_NOTE}</p>
        </div>
      ))}

      <h2>参加のしかた</h2>
      <div className="card">
        <label className="chk">
          <input type="radio" name="mode" value="solo" defaultChecked />
          <span>
            <strong>単体モード</strong>
            <br />
            <span className="small muted">
              自分専用のプレローンチページとして利用します。新着一覧には掲載されますが、他案件の紹介枠には参加しません。
            </span>
          </span>
        </label>
        <label className="chk">
          <input type="radio" name="mode" value="coop" />
          <span>
            <strong>協力モード</strong>
            <br />
            <span className="small muted">
              登録完了画面などで他のプロジェクトを紹介する代わりに、自分のプロジェクトも他案件の紹介枠に表示されます。
            </span>
          </span>
        </label>
        <p className="hint" style={{ marginTop: 9 }}>どちらを選んでも新着一覧には掲載されます。</p>
      </div>

      <h2>同意</h2>
      <div className="card">
        {OWNER_CONSENT_ITEMS.map((t, i) => (
          <label className="chk" key={t}>
            <input type="checkbox" name={`a${i}`} required />
            <span>{t}</span>
          </label>
        ))}
        <label className="chk">
          <input type="checkbox" name="terms" required />
          <span>利用規約に同意します</span>
        </label>
      </div>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? '申請中…' : '掲載を申請する'}
        </button>
      </div>
    </form>
  );
}
