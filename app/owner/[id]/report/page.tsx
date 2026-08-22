import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store.ts';
import {
  computeMetrics, rewardBreakdown, sourceBreakdown, signupDistribution, formatYen,
} from '@/lib/metrics.ts';
import { GAUGE_NOTE, DETECTION_RULES, DETECTION_CAVEAT, REPORT_NOT_SHOWN } from '@/lib/copy.ts';
import type { ExcludeReason } from '@/lib/types.ts';

/**
 * 需要検証レポート（docs/project-page-spec.md §9）
 *
 * ★ 単一の「信頼スコア」に集約しない。
 *   キュレーターが根拠を自分で確認できることを最優先する。
 * ★ 未実装の検出ルールも開示する。
 */

const REASON_JA: Record<ExcludeReason, string> = {
  unverified: '未認証',
  duplicate_email: 'メールアドレス重複',
  duplicate_reward: '同一リターンへの重複',
  rate_limited: 'レート制限',
  bot: 'ボット判定',
  owner_self: '作成者本人',
  declared_insider: '関係者として申告',
};

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const p = store.projects.find((x) => x.id === id);
  if (!p) notFound();

  const m = computeMetrics(p, store.interests, store.views, store.deliveries);
  const rewards = rewardBreakdown(p, store.interests);
  const sources = sourceBreakdown(p, store.interests, store.views);
  const dist = signupDistribution(p, store.interests);
  const maxWeek = Math.max(1, ...dist.map((d) => d.count));

  const excludeBreakdown = new Map<ExcludeReason, number>();
  for (const i of store.interests) {
    if (i.projectId !== p.id || !i.excludedReason) continue;
    excludeBreakdown.set(i.excludedReason, (excludeBreakdown.get(i.excludedReason) ?? 0) + 1);
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <h1>需要検証レポート</h1>
      <p className="muted small">
        {p.title}／集計期間：{p.createdAt.slice(0, 10)} 〜 {today}
      </p>

      <h2>規模</h2>
      <dl className="kpi">
        <div><dt>有効ユニーク閲覧数</dt><dd>{m.validViews}</dd></div>
        <div><dt>認証済みユニーク支援意向者数</dt><dd>{m.verifiedIntents}</dd></div>
        <div><dt>支援意向率</dt><dd>{m.intentRate}<small>%</small></dd></div>
      </dl>
      <div className="notice">
        支援意向率＝認証済み支援意向者数 ÷ 有効ユニーク閲覧数。
        有効ユニーク閲覧数は、ボット判定・重複を除いた値です。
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
        リターンを選択しない軽い意思表示です。
        <strong>支援意向登録とは別に集計しており、上の「規模」の数字には含めていません。</strong>
      </p>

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
        <strong>{GAUGE_NOTE}</strong>
        意向額は、有効と判定された支援意向のリターン価格を単純合計したものです。
        転換率の実測データが蓄積していないため、予測支援額は算出していません。
      </div>

      <h2>リターン別の登録数</h2>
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

      <h2>流入元の分布と流入元別の支援意向率</h2>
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

      <h2>登録日時の分布</h2>
      {dist.length > 0 ? (
        <div className="dist">
          {dist.map((d) => (
            <div key={d.weekStart} style={{ display: 'contents' }}>
              <span>{d.weekStart}週</span>
              <div className="track"><i style={{ width: `${Math.round((d.count / maxWeek) * 100)}%` }} /></div>
              <span className="n">{d.count} 件</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="small muted">まだ登録がありません。</p>
      )}

      <h2>健全性</h2>
      <div className="scroll">
        <table>
          <tbody>
            <tr><th>除外された登録</th><td className="v">{m.excluded} 件</td></tr>
            {[...excludeBreakdown.entries()].map(([reason, n]) => (
              <tr key={reason}>
                <th>　内訳：{REASON_JA[reason]}</th>
                <td className="v">{n} 件</td>
              </tr>
            ))}
            <tr><th>未認証のまま</th><td className="v">{m.unverified} 件</td></tr>
            <tr><th>支援意向の取消</th><td className="v">{m.cancelled} 件</td></tr>
            <tr><th>作成者・関係者として申告された登録</th><td className="v">{m.insiderDeclared} 件</td></tr>
            <tr>
              <th>公開直前に再確認できた人数</th>
              <td className="v">{m.reconfirmed} 件（{m.reconfirmRate}%）</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="tiny muted">
        除外された登録および関係者として申告された登録は、上の「規模」「金額」の数字から除いています。
      </p>

      <h2>不正検出ルールの概要</h2>
      <ul className="small">
        {DETECTION_RULES.map((r) => (
          <li key={r.text} className={r.implemented ? undefined : 'muted'}>{r.text}</li>
        ))}
      </ul>
      <div className="notice">{DETECTION_CAVEAT}</div>

      <h2>目標金額とリターンの変更履歴</h2>
      <p className="small muted">
        変更はありません。変更履歴は削除できません。集計期間中のすべての変更を記載します。
      </p>

      <h2>本レポートが示さないこと</h2>
      <ul className="small">
        {REPORT_NOT_SHOWN.map((t) => <li key={t}>{t}</li>)}
      </ul>

      <div className="row">
        <Link className="btn ghost" href={`/owner/${p.id}`}>戻る</Link>
      </div>
    </>
  );
}
