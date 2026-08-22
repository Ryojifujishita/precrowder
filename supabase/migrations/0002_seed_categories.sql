-- =====================================================================
-- 初期データ：カテゴリ
--
-- 0001_init.sql から欠落していたため別ファイルにした。
-- projects.category_id が参照するため、これが無いと案件を作成できない。
--
-- 何度実行しても安全（on conflict do nothing）。
-- =====================================================================

insert into categories (id, name_ja, sort_order) values
  ('living',     '生活雑貨・インテリア',   10),
  ('gadget',     'ガジェット・家電',       20),
  ('stationery', '文具・ステーショナリー', 30),
  ('kitchen',    'キッチン・調理',         40),
  ('outdoor',    'アウトドア',             50)
on conflict (id) do nothing;

-- 確認用
-- select * from categories order by sort_order;
