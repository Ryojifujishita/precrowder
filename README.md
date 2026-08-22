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

**案件データはモックで動いている。** 実行者Auth（Supabase Auth）と画像アップロード（Supabase Storage）
は本番接続、案件データ本体（`projects`等）は `lib/data.ts` ＋ `lib/store.ts` のモックストア。

| 機能 | 状態 |
|---|---|
| 新着一覧・カテゴリ絞り込み | 動作。サムネイル上に進捗バーオーバーレイ（`showGauge`時のみ） |
| プロジェクト詳細 | 動作 |
| 支援意向登録・「気になる」登録 | 動作 |
| メール認証（模擬メールボックス） | 動作 |
| 登録内容の確認・変更・取消 | 動作 |
| 公開直前の再確認 | 動作 |
| CF遷移の計測（`/go/[token]`） | 動作 |
| 通報フォーム | 動作 |
| 実行者Auth（メール+パスワード）・マイページ | 動作。支援者側は引き続きパスワードレス |
| 実行者ダッシュボード | 動作。所有者本人のみ閲覧可 |
| 需要検証レポート | 動作 |
| 本番CFへの転記用出力 | 動作（Markdown・テキスト・CSV） |
| プロジェクト作成・編集・自動品質チェック | 動作 |
| 開発ストーリーのリッチ編集（note.com風） | 動作。見出し・太字・斜体・箇条書き・画像・YouTube動画 |
| AI運用ログ（管理画面＋API） | 動作 |

---

## 構成

```
app/
  actions.ts            Server Actions。interests に触れる処理はすべてここ
  (auth)/                実行者ログイン・サインアップ（Supabase Auth）
  api/ops/events/         AIエージェント向け運用ログAPI
  api/upload-image/       エディタの画像アップロード（Supabase Storage）
  Steps.tsx              登録の進捗表示
  page.tsx               新着一覧
  p/[id]/                詳細・登録・通報
  sent/[token]/          確認メール（模擬）
  verify/[token]/        認証 → 完了 → 関連案件
  i/[token]/             登録の管理・再確認
  go/[token]/            CF遷移の計測とリダイレクト
  owner/                 実行者ダッシュボード・レポート・転記用出力・運用ログ・マイページ
  owner/layout.tsx        認証保護（未ログインは /login へ）
  owner/_components/      StoryEditor（note.com風エディタ）
lib/
  copy.ts               ★ 変更してはいけない文言。直書き禁止
  types.ts              ドメイン型（schema.sql に対応）
  quality.ts            構造化バリデーション12項目
  metrics.ts            集計。予測支援額を返す関数を作らない
  store.ts              登録・認証・取消・A/B・運用ログ。Supabase 接続時はここを差し替える
  data.ts               モックデータ
  export.ts             本番CFへの転記用出力（Markdown・テキスト・CSV）
  richtext.ts            RichContent（Tiptap JSON）のHTML/Markdown変換・文字数抽出
  placeholder.ts          サムネイルのカテゴリ別プレースホルダー
  owner-guard.ts          /owner/[id]/* の所有者チェック共通処理
  supabase/              クライアント（env / client / server）。server.ts に実行者Auth用
                         createServerClient / getAuthedUser を追加
proxy.ts                 セッションリフレッシュ専任（Next.js 16の旧middleware）
scripts/
  check-supabase.mjs         疎通と RLS の自動検証（29項目）
  manual-rls-check.mjs       RLS §4.3・4.4・4.6・4.7 の手動検証（11項目）
  manual-rls-check-metrics.mjs RLS §4.5 集計定義の手動検証（10項目）
supabase/
  migrations/0001_init.sql   docs/phase1a/schema.sql の写し
  migrations/0003_operation_logs.sql  運用ログテーブル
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
| 実行者Authと支援者パスワードレスは別基盤 | `app/(auth)/`（実行者）と登録フォームの `manage_token`（支援者）を分離 |
| 開発ストーリーは4セクション固定、自由レイアウトにしない | セクション内部のみリッチ化（`lib/richtext.ts`）、セクション追加UIを作らない |
| 動画は外部URL埋め込みのみ、ファイルアップロードしない | Tiptapの`youtube`ノードのみ許可、動画ファイルの拡張子は`allowed_mime_types`に含めない |
| 画像・動画の埋め込みsrcをホワイトリスト検証 | `lib/richtext.ts` の `renderToHtml` が自ドメイン・YouTube以外を描画しない |
| 運用ログAPIから支援者個票を返さない | `app/api/ops/events` は `operationLogs` のみ参照、`interests` に触れない |

---

## テスト

`npm test` で 57 件。`node --test` の TypeScript 直接実行を使っている（Tiptap以外は追加依存なし）。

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
| スキーマ | 適用済み（0001, 0002, 0003） |
| Storage | `project-images` バケット作成済み（`supabase/README.md` 参照） |
| Auth | Email（メール+パスワード）プロバイダ有効化が必要（実行者ログイン用） |

適用の手順は `supabase/README.md`。

**secret key（`sb_secret_...`）はチャットや共有ドキュメントに貼らない。**
`.env.local` の `SUPABASE_SECRET_KEY=` に直接書く。`NEXT_PUBLIC_` を付けない。

適用後は `npm run check:supabase` を実行する。
ただしこれは `docs/phase1a/rls.md` §4 の33項目のうち §4.2 と §4.8 のみ。
残りは SQL エディタで手動確認する。

§4.3〜§4.7 の手動確認手順は `supabase/manual-rls-check.sql` に用意してある。
