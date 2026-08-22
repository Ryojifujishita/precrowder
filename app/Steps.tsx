/** 登録の進捗表示（docs/phase1a/screens.md §4.3） */
const LABELS = ['リターン選択', 'メール入力', '内容の確認', 'メール認証', '完了'];

export default function Steps({ current }: { current: number }) {
  return (
    <div className="steps">
      {LABELS.map((l, i) => {
        const n = i + 1;
        const cls = n === current ? 'on' : n < current ? 'done' : '';
        return <div key={l} className={cls}>{n} {n === current ? l : ''}</div>;
      })}
    </div>
  );
}
