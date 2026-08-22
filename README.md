# prelaunch-web

Phase 1A の実装。設計の正本は **Google ドライブ側の `dev_crowdfunding_comu/docs/`**。

```
G:\マイドライブ\dev_crowdfunding_comu\docs\
  concept.md            サービスの全体像
  mvp.md                実装範囲
  project-page-spec.md  画面とデータの仕様
  metrics.md            計測の定義
  risks.md              リスクと判断基準
  legal/                法務文書（専門家確認前の下書き）
  phase1a/              スキーマ・RLS・画面・アーキテクチャ
```

**コードだけを直して設計側を放置しない。** 乖離するとレビューの基準が失われる。

---

## なぜドライブの外にあるのか

`node_modules` は数万ファイルある。Google ドライブ配下に置くと同期が走り続け、
インストールの失敗やファイルロックの原因になる。**コードはローカルディスクに置く。**

---

## 動かす

```bash
npm install
npm run dev
```

`http://localhost:3000`

Node はポータブル版（`%LOCALAPPDATA%\nodejs-portable`）。
PATH が通っていないシェルでは先にこれを実行する。

```bash
$env:Path = "$env:LOCALAPPDATA\nodejs-portable;$env:Path"
```

---

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | 開発サーバー |
| `npm run build` | 本番ビルド（TypeScript の検査を含む） |
| `npm test` | 単体テスト（Node 標準の `node --test`。追加の依存なし） |
| `npm run check:supabase` | Supabase の疎通と RLS の自動検証 |
| `npm run check` | 上3つをまとめて実行 |

---

## 現在の状態

**モックデータで動いている。** Supabase のスキーマ適用が済むまでは `lib/data.ts` を読む。

| 機能 | 状態 |
|---|---|
| 新着一覧・カテゴリ絞り込み | 動作 |
| プロジェクト詳細 | 動作 |
| 支援意向登録・「気になる」登録 | 動作 |
| メール認証（模擬メールボックス） | 動作 |
| 登録内容の確認・変更・取消 | 動作 |
| 公開直前の再確認 | 動作 |
| CF遷移の計測（`/go/[token]`） | 動作 |
| 通報フォーム | 動作 |
| 実行者ダッシュボード | 動作 |
| 需要検証レポート | 動作 |
| 本番CFへの転記用出力 | 動作（Markdown・テキスト・CSV） |
| プロジェクト作成・編集・自動品質チェック | 動作 |

---

## 構成

```
app/
  actions.ts            Server Actions。interests に触れる処理はすべてここ
  Steps.tsx             登録の進捗表示
  page.tsx              新着一覧
  p/[id]/               詳細・登録・通報
  sent/[token]/         確認メール（模擬）
  verify/[token]/       認証 → 完了 → 関連案件
  i/[token]/            登録の管理・再確認
  go/[token]/           CF遷移の計測とリダイレクト
  owner/                実行者ダッシュボード・レポート・転記用出力
lib/
  copy.ts               ★ 変更してはいけない文言。直書き禁止
  types.ts              ドメイン型（schema.sql に対応）
  quality.ts            構造化バリデーション12項目
  metrics.ts            集計。予測支援額を返す関数を作らない
  store.ts              登録・認証・取消・A/B。Supabase 接続時はここを差し替える
  data.ts               モックデータ
  export.ts             本番CFへの転記用出力（Markdown・テキスト・CSV）
  supabase/             クライアント（env / client / server）
scripts/
  check-supabase.mjs         疎通と RLS の自動検証（29項目）
  manual-rls-check.mjs       RLS §4.3・4.4・4.6・4.7 の手動検証（11項目）
  manual-rls-check-metrics.mjs RLS §4.5 集計定義の手動検証（10項目）
supabase/
  migrations/0001_init.sql   docs/phase1a/schema.sql の写し
```

---

## 実装で守っていること

設計上の判断を、コードの構造で守る。

| 守ること | どこで |
|---|---|
| 変更してはいけない文言を直書きしない | `lib/copy.ts` に集約。テストで禁止表現の混入を検査 |
| 主CTAより前に他案件を置かない | `app/p/[id]/page.tsx` のコンポーネント順序を固定 |
| 単体モードでは関連案件を出さない | `relatedProjects()` が空配列を返す |
| ゲージの既定は非公開 | `showGauge` の既定 false |
| 同意を目的ごとに分ける | チェックボックスを分離。カテゴリ通知に `defaultChecked` を付けない |
| 未認証を集計に入れない | `isCountableIntent()` の条件 |
| 「気になる」を支援意向に足さない | 別関数・別カウント |
| 予測支援額を出さない | `ProjectMetrics` に該当する列を作らない。テストで検査 |
| CF遷移を2回目で上書きしない | `recordTransition()` |
| A/B割当を訪問者単位で固定 | `abVariant()` |
| 支援者にアカウントを作らせない | フォームに password / username / 住所 / 電話 / SNS連携が無い |
| メールアドレスを実行者へ渡さない | Supabase 接続後は RLS で担保（`docs/phase1a/rls.md`） |

---

## テスト

`npm test` で 52 件。`node --test` の TypeScript 直接実行を使っている（追加依存なし）。

- 構造化バリデーション12項目が**それぞれ単独で** `needs_revision` になること
- 重複登録の拒否／大文字・空白違いの同一視／取消後の再登録
- 未認証・取消・除外が集計に入らないこと
- 「気になる」が支援意向に足されないこと
- 予測を示す指標が存在しないこと
- CF遷移の2回目で上書きされないこと
- A/B割当が訪問者単位で固定されること
- 単体モードの関連案件が空になること
- 禁止表現がコピー定数に混入していないこと

---

## Supabase

| 項目 | 値 |
|---|---|
| Project | `jvjqjxongrqcwejrkmgo` |
| URL | `https://jvjqjxongrqcwejrkmgo.supabase.co` |
| スキーマ | 適用済み（0001, 0002） |

適用の手順は `supabase/README.md`。

**secret key（`sb_secret_...`）はチャットや共有ドキュメントに貼らない。**
`.env.local` の `SUPABASE_SECRET_KEY=` に直接書く。`NEXT_PUBLIC_` を付けない。

適用後は `npm run check:supabase` を実行する。
ただしこれは `docs/phase1a/rls.md` §4 の33項目のうち §4.2 と §4.8 のみ。
残りは SQL エディタで手動確認する。

§4.3〜§4.7 の手動確認手順は `supabase/manual-rls-check.sql` に用意してある。
