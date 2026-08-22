import Link from 'next/link';
import { computeMetrics, rewardBreakdown, sourceBreakdown, formatYen } from '@/lib/metrics.ts';
import { GAUGE_NOTE } from '@/lib/copy.ts';
import { requireOwnedProject } from '@/lib/owner-guard.ts';

/**
 * 実行者ダッシュボード（docs/phase1a/screens.md §4.7）
 *
 * ★ 集計値のみを表示する。個票は取得しない。
 * ★ 有効ユニーク閲覧数が50未満なら「評価対象外」を出す（docs/risks.md §5.1）
 * ★ 「気になる」は別枠。支援意向登録と混ぜない
 */
export default async function Dashboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, project: p } = await requireOwnedProject(id);

  const m = computeMetrics(p, store.interests, store.views, store.deliveries);
  const rewards = rewardBreakdown(p, store.interests);
  const sources = sourceBreakdown(p, store.interests, store.views);
  const underThreshold = m.validViews < 50;

  return (
    <>
      <h1>ダッシュボード</h1>
      <p className="muted small">{p.title}</p>

      <dl className="kpi">
        <div><dt>有効ユニーク閲覧数</dt><dd>{m.validViews}</dd></div>
        <div><dt>認証済み支援意向者数</dt><dd>{m.verifiedIntents}</dd></div>
        <div><dt>支援意向率</dt><dd>{m.intentRate}<small>%</small></dd></div>
      </dl>

      {underThreshold && (
        <div className="notice">
          有効ユニーク閲覧数が50に達していないため、<strong>支援意向率の評価対象外</strong>です。
          まずご自身の見込み顧客へページを共有してください。
        </div>
      )}

      <h2>金額</h2>
      <div className="scroll">
        <table>
          <tbody>
            <tr><th>有効と判定された意向額</th><td className="v">{formatYen(m.intentAmount)} 円</td></tr>
            <tr><th>目標金額</th><td className="v">{formatYen(m.goalAmount)} 円</td></tr>
            <tr><th>意向額ベースの達成率</th><td className="v">{m.intentRatio}%</td></tr>
          </tbody>
        </table>
      </div>
      <div className="notice" style={{ marginTop: 11 }}>
        {GAUGE_NOTE}転換率の実測データがないため、予測支援額は算出していません。
      </div>

      <h2>「気になる」登録（補助指標）</h2>
      <div className="scroll">
        <table>
          <tbody>
            <tr><th>登録数</th><td className="v">{m.watchCount}</td></tr>
            <tr><th>登録率</th><td className="v">{m.watchRate}%</td></tr>
          </tbody>
        </table>
      </div>
      <p className="tiny muted">
        支援意向登録とは別に集計しています。上の「支援意向率」には含みません。
      </p>

      <h2>リターン別</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>リターン</th><th className="v">価格</th><th className="v">登録数</th></tr></thead>
          <tbody>
            {rewards.map(({ reward, count }) => (
              <tr key={reward.id}>
                <td>{reward.name}</td>
                <td className="v">{formatYen(reward.price)} 円</td>
                <td className="v">{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>流入元別</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>流入元</th><th className="v">有効閲覧</th><th className="v">意向登録</th><th className="v">意向率</th></tr>
          </thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.sourceClass}>
                <td>{s.label}</td>
                <td className="v">{s.views}</td>
                <td className="v">{s.intents}</td>
                <td className="v">{s.rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>健全性</h2>
      <div className="scroll">
        <table>
          <tbody>
            <tr><th>未認証のまま</th><td className="v">{m.unverified} 件</td></tr>
            <tr><th>除外された登録</th><td className="v">{m.excluded} 件</td></tr>
            <tr><th>取り消された登録</th><td className="v">{m.cancelled} 件</td></tr>
            <tr><th>関係者として申告された登録</th><td className="v">{m.insiderDeclared} 件</td></tr>
            <tr><th>カテゴリ通知への同意</th><td className="v">{m.categoryConsent} 件</td></tr>
          </tbody>
        </table>
      </div>

      <h2>本番公開（Phase 0B）</h2>
      <div className="scroll">
        <table>
          <tbody>
            <tr>
              <th>公開直前に再確認できた人数</th>
              <td className="v">{m.reconfirmed} 件（{m.reconfirmRate}%）</td>
            </tr>
            <tr>
              <th>公開後24時間のCF遷移</th>
              <td className="v">{m.cfTransition24h} 人（{m.cfTransitionRate}%）</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="tiny muted">
        母数は「公開直前の再確認に応答した人」です。同じ方が複数回クリックしても1人として数えます。
      </p>

      <h2>表示設定</h2>
      <div className="card">
        <p className="small" style={{ margin: 0 }}>
          公開ページの金額ベースの達成率ゲージ：<strong>{p.showGauge ? '表示' : '非表示'}</strong>
        </p>
        <p className="hint" style={{ marginTop: 6 }}>
          既定は非公開です。数字が伸びていない段階で公開する必要はありません。
          切り替え機能は編集画面の実装時に追加します。
        </p>
      </div>

      <div className="notice">
        登録者のメールアドレスは実行者へ提供されません。本番公開時の通知配信は運営が代行します。
      </div>

      <div className="row">
        <Link className="btn" href={`/owner/${p.id}/report`}>需要検証レポート</Link>
        <Link className="btn sec" href={`/owner/${p.id}/export`}>本番CFへの転記用出力</Link>
        <Link className="btn ghost" href={`/owner/${p.id}/log`}>運用ログ</Link>
        <Link className="btn ghost" href={`/p/${p.id}`}>公開ページ</Link>
      </div>
    </>
  );
}
