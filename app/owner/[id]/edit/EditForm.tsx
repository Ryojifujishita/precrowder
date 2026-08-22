'use client';

import { useActionState } from 'react';
import { editProjectAction, type EditFormState } from '@/app/actions.ts';
import { REWARD_LIMIT_NOTE } from '@/lib/copy.ts';
import type { Category, Project } from '@/lib/types.ts';

const PLATFORMS = ['未定', 'Makuake', 'CAMPFIRE', 'GREEN FUNDING'];

export default function EditForm({ project, categories }: { project: Project; categories: Category[] }) {
  const [state, action, pending] = useActionState<EditFormState, FormData>(editProjectAction, {});
  const r = (i: number) => project.rewards[i];

  return (
    <form action={action}>
      <input type="hidden" name="projectId" value={project.id} />
      {state.error && <div className="notice" role="alert" style={{ marginBottom: 14 }}>{state.error}</div>}

      <label className="f">タイトル（40文字以内）</label>
      <input type="text" name="title" maxLength={40} required defaultValue={project.title} />

      <label className="f">キャッチコピー（100文字以内）</label>
      <input type="text" name="catchcopy" maxLength={100} required defaultValue={project.catchcopy} />

      <label className="f">カテゴリ</label>
      <select name="categoryId" defaultValue={project.categoryId}>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.nameJa}</option>)}
      </select>

      <label className="f">想定プラットフォーム</label>
      <select name="cfPlatform" defaultValue={project.cfPlatform}>
        {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
      </select>

      <label className="f">想定公開時期（YYYY年M月）</label>
      <input type="text" name="plannedLaunch" required defaultValue={project.plannedLaunch} placeholder="2027年2月" />

      <label className="f">目標金額（円）</label>
      <input type="number" name="goalAmount" required min={1} defaultValue={project.goalAmount} />

      <label className="f">メイン画像の説明（開発中は文字で代用）</label>
      <input type="text" name="mainImageAlt" defaultValue={project.mainImageAlt} />

      <label className="f">動画URL（任意・外部URLのみ）</label>
      <input type="url" name="videoUrl" defaultValue={project.videoUrl} placeholder="https://..." />

      <h2>開発ストーリー</h2>
      <p className="small muted">各セクション100文字以上。本番CFページへそのまま流用できる粒度で書いてください。</p>

      <label className="f">なぜ作るのか</label>
      <textarea name="background" required defaultValue={project.story.background} />

      <label className="f">現在の進捗</label>
      <textarea name="progress" required defaultValue={project.story.progress} />

      <label className="f">これからのスケジュール</label>
      <textarea name="schedule" required defaultValue={project.story.schedule} />

      <label className="f">リスクと課題</label>
      <textarea name="risks" required defaultValue={project.story.risks} />

      <h2>リターン</h2>
      {[0, 1, 2].map((i) => (
        <div className="card" key={i}>
          <label className="f">リターン名 {i + 1}</label>
          <input type="text" name={`rn${i}`} defaultValue={r(i)?.name ?? ''} required={i === 0} />
          <label className="f">価格（円）</label>
          <input type="number" name={`rp${i}`} min={1} defaultValue={r(i)?.price ?? ''} required={i === 0} />
          <label className="f">内容</label>
          <input type="text" name={`rd${i}`} defaultValue={r(i)?.description ?? ''} />
          <label className="f">提供予定時期（YYYY年M月）</label>
          <input type="text" name={`rt${i}`} defaultValue={r(i)?.deliveryMonth ?? ''} placeholder="2027年6月" />
          <label className="f">予定数量（任意）</label>
          <input type="number" name={`rl${i}`} min={1} defaultValue={r(i)?.plannedQty ?? ''} />
          <p className="hint">{REWARD_LIMIT_NOTE}</p>
        </div>
      ))}

      <h2>参加のしかた</h2>
      <div className="card">
        <label className="chk">
          <input type="radio" name="mode" value="solo" defaultChecked={project.mode !== 'coop'} />
          <span>
            <strong>単体モード</strong>
            <br />
            <span className="small muted">
              自分専用のプレローンチページとして利用します。新着一覧には掲載されますが、他案件の紹介枠には参加しません。
            </span>
          </span>
        </label>
        <label className="chk">
          <input type="radio" name="mode" value="coop" defaultChecked={project.mode === 'coop'} />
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

      <h2>関係者・テスト登録の除外</h2>
      <div className="card">
        <label className="f">除外するメールアドレス（改行区切り）</label>
        <textarea name="insiders" defaultValue={project.insiderEmails.join('\n')} />
        <p className="hint">
          申告した登録は集計から除かれますが、<strong>件数はレポートに表示されます</strong>。隠すためのものではありません。
        </p>
      </div>

      <div className="row">
        <button className="btn" type="submit" disabled={pending}>{pending ? '保存中…' : '保存する'}</button>
      </div>
      {(project.status === 'listed' || project.status === 'launched') && (
        <p className="tiny muted" style={{ marginTop: 10 }}>
          この案件は掲載中です。保存すると自動品質チェックが再実行され、条件を満たさない場合は掲載が外れます。
        </p>
      )}
    </form>
  );
}
