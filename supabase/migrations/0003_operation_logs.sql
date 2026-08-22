-- ---------------------------------------------------------------------
-- 運用ログ（実行者の操作イベント）
--
-- project_changes（フィールドのbefore/after）とは別に、
-- 「何が起きたか」を時系列で記録する。人間の管理画面と
-- AIエージェント向けAPI（/api/ops/events）の両方から参照する。
-- project_changes と同様、追記専用。更新・削除を拒否する。
-- ---------------------------------------------------------------------

create table operation_logs (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  actor_id    uuid not null references profiles(id),
  event_type  text not null check (event_type in (
    'project_created', 'project_edited', 'submitted_for_check',
    'quality_check_passed', 'quality_check_failed', 'listed', 'launched'
  )),
  detail      jsonb not null default '{}',
  occurred_at timestamptz not null default now()
);
create index on operation_logs (project_id, occurred_at);

-- 履歴の UPDATE / DELETE を拒否する（project_changes と同じ関数を再利用）
create trigger operation_logs_no_update
  before update or delete on operation_logs
  for each row execute function reject_change_mutation();

alter table operation_logs enable row level security;

-- 所有者は自分の案件のログのみ読める。INSERT はポリシーを作らず service_role 限定。
create policy operation_logs_owner_read on operation_logs
  for select to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));
