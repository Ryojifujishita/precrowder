import Link from 'next/link';
import { getStore } from '@/lib/store.ts';
import { computeMetrics } from '@/lib/metrics.ts';
import type { ProjectStatus } from '@/lib/types.ts';

export const metadata = { title: '実行者ダッシュボード' };

const STATUS_JA: Record<ProjectStatus, string> = {
  draft: '下書き', submitted: '申請中', needs_revision: '要修正', blocked: '掲載不可',
  listed: '掲載中', launched: '本番公開中', closed: '終了',
};

/**
 * 実行者の案件一覧。
 *
 * ★ 認証は未実装。Supabase Auth を入れるまで、誰でも全案件が見える。
 *   本番では docs/phase1a/rls.md のとおり所有者のみに絞る。
 */
export default async function OwnerList() {
  const store = getStore();

  return (
    <>
      <h1>実行者ダッシュボード</h1>

      <div className="notice">
        <strong>認証は未実装です。</strong>
        開発中のため、すべての案件が表示されます。本番では自分の案件のみに絞られます。
      </div>

      {store.projects.map((p) => {
        const m = computeMetrics(p, store.interests, store.views, store.deliveries);
        return (
          <div className="card" key={p.id}>
            <p style={{ margin: 0 }}><strong>{p.title}</strong></p>
            <p className="small muted" style={{ margin: '5px 0 10px' }}>
              {STATUS_JA[p.status]}／{p.mode === 'coop' ? '協力' : '単体'}モード／
              閲覧 {m.validViews}・支援意向 {m.verifiedIntents}人
            </p>
            <div className="row" style={{ marginTop: 0 }}>
              <Link className="btn sm" href={`/owner/${p.id}`}>ダッシュボード</Link>
              <Link className="btn sm sec" href={`/owner/${p.id}/report`}>需要検証レポート</Link>
              <Link className="btn sm ghost" href={`/owner/${p.id}/export`}>転記用出力</Link>
            </div>
          </div>
        );
      })}
    </>
  );
}
