import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getStore, abVariant, recordView, recordImpression } from '@/lib/store.ts';
import { categoryName } from '@/lib/data.ts';
import { relatedProjectsFrom } from '@/lib/related.ts';
import { computeMetrics, formatYen } from '@/lib/metrics.ts';
import {
  NOTICE_ITEMS, REWARD_LIMIT_NOTE, GAUGE_NOTE, CTA_NOTE, REWARD_PICK_NOTE, GAUGE_LABEL_SHORT,
} from '@/lib/copy.ts';
import { getOrCreateVisitorKey } from '@/lib/visitor.ts';
import { renderToHtml } from '@/lib/richtext.ts';
import { placeholderStyle, placeholderGlyph } from '@/lib/placeholder.ts';

/**
 * プロジェクト詳細（docs/phase1a/screens.md §4.2）
 *
 * 並び順を固定する。
 *   1 バッジ → 2 タイトル → 3 メイン画像 → 4 現況と主CTA
 *   → 5 ストーリー → 6 リターン → 7 注記 → 8 通報 → 9 関連案件
 *
 * ★ 4 より前に他案件へ離脱させる導線を置かない（docs/project-page-spec.md §5.2）
 * ★ 関連案件は最下部にのみ置く。単体モードでは出さない
 * ★ getStore() のライブデータを読む。動的に作成された案件も表示するため、
 *   generateStaticParams によるSSGは行わない（プロトタイプの3件も含め全件が対象）
 */
export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const p = store.projects.find((x) => x.id === id);
  // 公開扱いのステータスのみ表示する。draft/submitted/needs_revision/blocked は非公開
  // （docs/phase1a/schema.sql の projects_public_read ポリシーと一致させる）
  if (!p || !['listed', 'launched', 'closed'].includes(p.status)) notFound();

  const visitorKey = await getOrCreateVisitorKey();
  recordView(store, p.id, visitorKey, 'search_other');

  const m = computeMetrics(p, store.interests, store.views, store.deliveries);
  const related = relatedProjectsFrom(store, p.id);
  const variant = abVariant(store, p.id, visitorKey);
  if (variant === 'show' && related.length > 0) {
    for (const r of related) recordImpression(store, r.id, 'page_bottom');
  }

  return (
    <>
      {/* 1. バッジ */}
      <div className="badges" style={{ marginTop: 24 }}>
        <span className="badge">{categoryName(p.categoryId)}</span>
        <span className="badge">想定：{p.cfPlatform}</span>
        <span className="badge">{p.plannedLaunch} 公開予定</span>
        <span className="badge mode">{p.mode === 'coop' ? '協力' : '単体'}モード</span>
      </div>

      {/* 2. タイトル */}
      <h1 style={{ marginTop: 6 }}>{p.title}</h1>
      <p className="muted">{p.catchcopy}</p>

      {/* 3. メイン画像 */}
      <div className="ph ph-main" style={placeholderStyle(p.categoryId)}>
        <span className="ph-glyph">{placeholderGlyph(p.categoryId)}</span>
      </div>

      {/* 4. 現況と主CTA */}
      <div className="status">
        <div className="tiny muted">現在の反応</div>
        <div className="cnt">
          {m.verifiedIntents}
          <small>人が「支援したい」と回答</small>
        </div>
        <div className="tiny muted" style={{ marginTop: 7 }}>
          目標金額 {formatYen(p.goalAmount)} 円（本番クラウドファンディングでの目標）
        </div>

        {p.showGauge && (
          <div className="gauge">
            <div className="tiny muted" style={{ marginBottom: 6 }}>
              意向額ベースの達成率　{m.intentRatio}%
            </div>
            <div className="bar">
              <span style={{ width: `${Math.min(m.intentRatio, 100)}%` }} />
              <i style={{ left: '30%' }} />
            </div>
            <p className="tiny muted" style={{ marginTop: 7 }}>
              {GAUGE_NOTE}目盛りの線は参考ラインの30%です。
            </p>
          </div>
        )}

        <div className="row">
          <Link className="btn" href={`/p/${p.id}/intent`}>このリターンなら支援したい</Link>
          <Link className="btn sec" href={`/p/${p.id}/watch`}>公開されたら知らせてほしい</Link>
        </div>
        <p className="tiny muted" style={{ marginTop: 9 }}>{CTA_NOTE}</p>
      </div>

      {/* 5. 開発ストーリー */}
      <h2>なぜ作るのか</h2>
      <div className="story" dangerouslySetInnerHTML={{ __html: renderToHtml(p.story.background) }} />
      <h2>現在の進捗</h2>
      <div className="story" dangerouslySetInnerHTML={{ __html: renderToHtml(p.story.progress) }} />
      <h2>これからのスケジュール</h2>
      <div className="story" dangerouslySetInnerHTML={{ __html: renderToHtml(p.story.schedule) }} />
      <h2>リスクと課題</h2>
      <div className="story" dangerouslySetInnerHTML={{ __html: renderToHtml(p.story.risks) }} />

      {/* 6. リターン */}
      <h2>リターン</h2>
      <p className="small muted">{REWARD_PICK_NOTE}</p>
      {p.rewards.filter((r) => !r.archivedAt).map((r) => (
        <div className="rw" key={r.id}>
          <div className="rw-h">
            <span className="rw-p">{formatYen(r.price)} 円</span>
            <span className="rw-n">{r.name}</span>
          </div>
          <p style={{ margin: '6px 0 0' }}>{r.description}</p>
          <div className="rw-m">
            提供予定：{r.deliveryMonth}
            {r.plannedQty ? `／予定数量：${r.plannedQty}` : ''}
          </div>
          {r.plannedQty != null && <p className="rw-lim">{REWARD_LIMIT_NOTE}</p>}
          <Link className="btn sm" style={{ marginTop: 11 }} href={`/p/${p.id}/intent`}>
            これなら支援したい
          </Link>
        </div>
      ))}

      {/* 7. 注記 */}
      <div className="notice">
        <strong>このページについて</strong>
        <ul>
          {NOTICE_ITEMS.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </div>

      {/* 8. 通報 */}
      <p className="tiny" style={{ marginTop: 13 }}>
        <Link href={`/p/${p.id}/report`}>このプロジェクトを通報する</Link>
      </p>

      {/* 9. 関連案件（協力モードかつ表示群のみ・最下部） */}
      {variant === 'show' && related.length > 0 && (
        <section className="related">
          <h2 style={{ border: 0, marginBottom: 5 }}>ほかの公開前プロジェクト</h2>
          <p className="tiny muted">同じカテゴリで、まもなく公開を予定しているプロジェクトです。</p>
          <div className="grid">
            {related.map((x) => {
              const xIntentRatio = x.showGauge
                ? computeMetrics(x, store.interests, store.views, store.deliveries).intentRatio
                : null;
              return (
                <Link key={x.id} href={`/p/${x.id}`} className="pcard">
                  <div className="pcard-media">
                    <div className="ph" style={placeholderStyle(x.categoryId)}>
                      <span className="ph-glyph">{placeholderGlyph(x.categoryId)}</span>
                    </div>
                    {xIntentRatio !== null && (
                      <div className="pcard-progress">
                        <div className="lbl">
                          <span>{GAUGE_LABEL_SHORT}</span>
                          <span>{xIntentRatio}%</span>
                        </div>
                        <div className="bar"><span style={{ width: `${Math.min(xIntentRatio, 100)}%` }} /></div>
                      </div>
                    )}
                  </div>
                  <div className="pcard-b">
                    <p className="pcard-t">{x.title}</p>
                    <p className="tiny muted">{categoryName(x.categoryId)}</p>
                  </div>
                </Link>
              );
            })}
          </div>
          <p className="tiny muted" style={{ marginTop: 11 }}>
            ※ 関連案件は主CTAより後、ページ最下部にのみ表示しています。
          </p>
        </section>
      )}
    </>
  );
}
