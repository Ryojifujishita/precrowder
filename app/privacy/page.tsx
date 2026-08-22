export const metadata = { title: 'プライバシーポリシー' };

export default function Privacy() {
  return (
    <>
      <h1>プライバシーポリシー</h1>
      <div className="notice">
        <strong>これは下書きです。</strong>
        専門家の確認を経ていないため、実際の適用はできません。
        全文は設計リポジトリの <code>docs/legal/privacy-notice-draft.md</code> にあります。
      </div>

      <h2>利用目的</h2>
      <p className="small">目的ごとに分けて定めます。取得目的を超えた利用は行いません。</p>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>利用目的</th><th>同意の取り方</th></tr>
          </thead>
          <tbody>
            <tr><td>特定のプロジェクトの公開通知</td><td>登録時に取得（必須）</td></tr>
            <tr><td>同じカテゴリの新着のお知らせ</td><td><strong>別途、明示的に取得（任意）</strong></td></tr>
            <tr><td>本サービスに関するご案内</td><td>別途取得</td></tr>
            <tr><td>利用状況の分析</td><td>利用目的として明示</td></tr>
            <tr><td>不正・重複登録の検知</td><td>利用目的として明示</td></tr>
          </tbody>
        </table>
      </div>

      <h2>プロジェクト作成者への提供について</h2>
      <p className="small">
        <strong>ご登録いただいたメールアドレスを、プロジェクト作成者へお渡しすることはありません。</strong>
        お伝えするのは集計値のみです。公開通知の配信は運営が代行します。
      </p>

      <h2>開示・訂正・削除</h2>
      <p className="small">認証メールに記載のリンクから、ご自身で確認・変更・取消ができます。</p>
    </>
  );
}
