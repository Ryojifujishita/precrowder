# Supabase

スキーマの正本は設計リポジトリの `docs/phase1a/schema.sql`。
ここの `migrations/0001_init.sql` はその写し。

**変更するときは設計側を直してからコピーする。** ここだけ直すと乖離する。

---

## 適用のしかた

### 方法A：ダッシュボードのSQLエディタ（CLI不要）

1. https://supabase.com/dashboard/project/jvjqjxongrqcwejrkmgo/sql/new を開く
2. `migrations/0001_init.sql` の中身を全部貼る
3. Run

### 方法B：Supabase CLI

```bash
npx supabase link --project-ref jvjqjxongrqcwejrkmgo
npx supabase db push
```

`link` はデータベースのパスワードを聞いてくる。ダッシュボードの
Project Settings → Database → Database password から確認する。

---

## 適用後に必ずやること

```bash
npm run check:supabase
```

疎通と、`docs/phase1a/rls.md` §4.2 の「個票が漏れないこと」を自動で確認する。

**これが通っても、rls.md §4 の33項目すべてが済んだことにはならない。**
所有者チェック（§4.3・§4.4）はログインした実行者が必要なため、
別途 SQL エディタで手動確認する。
