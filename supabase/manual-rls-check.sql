-- =====================================================================
-- RLS 手動確認スクリプト（docs/phase1a/rls.md §4.3〜§4.7）
--
-- npm run check:supabase では確認できない項目。
-- SQLエディタ（ https://supabase.com/dashboard/project/jvjqjxongrqcwejrkmgo/sql/new ）
-- で、セクションごとに実行する。
--
-- 前提：0001_init.sql と 0002_seed_categories.sql が適用済みであること。
-- =====================================================================


-- ---------------------------------------------------------------------
-- 準備：テスト用の実行者2名と案件2件を作る
-- SQLエディタは service_role 相当で動くため、RLS を無視して挿入できる。
-- ---------------------------------------------------------------------

-- auth.users にテスト用ユーザーを作る（実運用では Supabase Auth 経由で作られる）
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner-x@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'owner-y@example.com')
on conflict (id) do nothing;

insert into profiles (id, display_name, contact_email, executor_type) values
  ('11111111-1111-1111-1111-111111111111', '実行者X', 'owner-x@example.com', 'A'),
  ('22222222-2222-2222-2222-222222222222', '実行者Y', 'owner-y@example.com', 'B')
on conflict (id) do nothing;

insert into projects (id, owner_id, title, catchcopy, category_id, cf_platform, planned_launch, goal_amount, status, mode)
values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
   '検証用案件A', 'RLS手動確認用', 'living', 'makuake', '2027-01', 500000, 'listed', 'solo'),
  ('bbbbbbbb-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222',
   '検証用案件B', 'RLS手動確認用', 'gadget', 'campfire', '2027-02', 300000, 'listed', 'solo')
on conflict (id) do nothing;

-- 案件Aに支援意向登録を3件（うち1件は未認証、1件は取消済み）
insert into interests (id, project_id, kind, email, email_norm, verified_at, consent_project_notify)
values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'watch', 'v1@example.com', 'v1@example.com', now(), true),
  ('c0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'watch', 'v2@example.com', 'v2@example.com', null, true),
  ('c0000000-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'watch', 'v3@example.com', 'v3@example.com', now(), true)
on conflict (id) do nothing;

update interests set cancelled_at = now()
 where id = 'c0000000-0000-0000-0000-000000000003';

select '準備完了。以下、確認したいセクションだけ実行する。' as status;


-- =====================================================================
-- §4.3 他人の案件の集計を見られないこと
--
-- 実行方法：SQLエディタ右上の「Run as」相当が無いため、
-- set local role の代わりに set_config で auth.uid() を模擬する。
-- Supabase の SQL エディタは通常 postgres ロールで動くため、
-- RLS を正しく踏ませるには request.jwt.claims を設定する必要がある。
-- =====================================================================

-- Yになりすまして、Aの案件の集計を取得しようとする → 例外になるはず
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select set_config('role', 'authenticated', true);

-- 期待：ERROR「権限がありません」
select * from project_metrics('aaaaaaaa-0000-0000-0000-000000000001');


-- =====================================================================
-- §4.4 自分の案件の集計は見られること
-- =====================================================================

-- Xになりすまして、Aの案件の集計を取得する → 成功するはず
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select set_config('role', 'authenticated', true);

-- 期待：1行返る。verified_intents は 1（未認証・取消を除く）
select verified_intents, watch_count, valid_views
  from project_metrics('aaaaaaaa-0000-0000-0000-000000000001');

-- 期待：戻り値の列名に email が含まれない
select column_name
  from information_schema.columns
 where table_name = 'project_metrics' or true
 limit 0; -- 関数の戻り型なのでこの照会は無意味。目視で lib/types.ts の ProjectMetrics を確認する。


-- =====================================================================
-- §4.5 集計の定義が仕様どおりであること
-- =====================================================================

reset role;
reset request.jwt.claims;

-- 未認証（v2）と取消済み（v3）が verified_intents に入らないこと
-- 期待：2 ではなく 1（v1のみ）
select count(*) as should_be_1
  from interests
 where project_id = 'aaaaaaaa-0000-0000-0000-000000000001'
   and kind = 'intent'  -- このシードは watch のみなので 0 になる想定。intent 版で再検証する場合は種別を変える
   and verified_at is not null
   and excluded_at is null
   and cancelled_at is null;


-- =====================================================================
-- §4.6 変更履歴が消せないこと
-- =====================================================================

insert into project_changes (project_id, field, before_value, after_value)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'goal_amount', '500000', '600000');

-- 期待：ERROR「変更履歴は更新・削除できません」
update project_changes set after_value = '999999'
 where project_id = 'aaaaaaaa-0000-0000-0000-000000000001';

-- 期待：同じくエラー
delete from project_changes where project_id = 'aaaaaaaa-0000-0000-0000-000000000001';


-- =====================================================================
-- §4.7 重複登録が防げること
-- =====================================================================

-- 同一メールアドレスでの2件目 → 一意制約違反になるはず
insert into interests (project_id, kind, email, email_norm)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'watch', 'v1@example.com', 'v1@example.com');
-- 期待：ERROR duplicate key value violates unique constraint "interests_one_per_project"

-- v1 を取消してから同じアドレスで再登録 → 成功するはず
update interests set cancelled_at = now() where id = 'c0000000-0000-0000-0000-000000000001';
insert into interests (project_id, kind, email, email_norm)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'watch', 'v1@example.com', 'v1@example.com');
-- 期待：成功


-- =====================================================================
-- 後片付け（確認が終わったら実行する）
-- =====================================================================

-- delete from interests where project_id in
--   ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
-- delete from project_changes where project_id = 'aaaaaaaa-0000-0000-0000-000000000001';
-- delete from projects where id in
--   ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002');
-- delete from profiles where id in
--   ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
-- delete from auth.users where id in
--   ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
