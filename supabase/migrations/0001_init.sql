-- =====================================================================
-- Phase 1A スキーマ（Supabase / PostgreSQL）
--
-- 前提：
--   ・Phase 0A の結果で変わる。着手前に docs/risks.md §5 の判定を経ること
--   ・docs/mvp.md §1 に個別列挙した機能のみを対象とする
--   ・pgvector は有効化しない（docs/mvp.md §6）
--   ・未実装の機能のためのカラムを先行して作らない
--
-- 設計上の要点：
--   1. 実行者は登録者のメールアドレスを直接参照できない（§RLS）
--   2. 計測の6段階を最初から状態として持つ（docs/metrics.md §1）
--   3. 変更履歴は削除できない
--   4. 支援者はアカウントを持たない。トークンで自分の登録を操作する
--   5. カテゴリ・タグは正規化する
--   6. ユーザー生成テキストに将来 翻訳版の行を足せる構造にする
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- マスタ
-- ---------------------------------------------------------------------

create table categories (
  id          text primary key,               -- 'living', 'gadget' など
  name_ja     text not null,
  sort_order  int  not null default 0
);

create table tags (
  id          text primary key,
  name_ja     text not null
);

-- ---------------------------------------------------------------------
-- 実行者
-- ---------------------------------------------------------------------

create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  contact_email text not null,
  -- Phase 0A の分類をそのまま持ち込む（docs/concept.md §2）
  executor_type text check (executor_type in ('A','B')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- プロジェクト
-- ---------------------------------------------------------------------

create type project_status as enum ('draft','submitted','needs_revision','blocked','listed','launched','closed');
create type project_mode   as enum ('solo','coop');   -- 単体モード / 協力モード

create table projects (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references profiles(id) on delete cascade,
  title         text not null check (char_length(title) <= 40),
  catchcopy     text not null check (char_length(catchcopy) <= 100),
  category_id   text not null references categories(id),
  cf_platform   text not null,                 -- 'makuake' / 'campfire' / 'greenfunding' / 'undecided'
  planned_launch text not null,                -- 'YYYY-MM'
  goal_amount   bigint not null check (goal_amount > 0),
  status        project_status not null default 'draft',
  mode          project_mode   not null default 'solo',
  -- 金額ベースの達成率ゲージ。既定は非公開（docs/project-page-spec.md §10）
  show_gauge    boolean not null default false,
  -- 本番CF公開後に埋める
  cf_url        text,
  launched_at   timestamptz,
  listed_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index on projects (status, listed_at desc);
create index on projects (category_id, status);
create index on projects (owner_id);

create table project_tags (
  project_id uuid references projects(id) on delete cascade,
  tag_id     text references tags(id),
  primary key (project_id, tag_id)
);

-- 開発ストーリーはセクション単位で保持する（docs/mvp.md §6）
create type story_kind as enum ('background','progress','schedule','risks');

create table project_sections (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  kind        story_kind not null,
  -- 将来 翻訳版の行を足せるよう locale を持つ。初期は 'ja' のみ
  locale      text not null default 'ja',
  body        text not null,
  updated_at  timestamptz not null default now(),
  unique (project_id, kind, locale)
);

create type media_kind as enum ('main_image','sub_image','video_url');

create table project_media (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  kind        media_kind not null,
  -- video_url は外部URLの埋め込みのみ。ファイルの直接アップロードは Phase 1B
  url         text not null,
  alt_text    text,
  sort_order  int not null default 0
);

create table rewards (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects(id) on delete cascade,
  name          text not null,
  price         bigint not null check (price > 0),
  description   text not null,
  delivery_month text not null,                -- 'YYYY-MM'
  -- 予定数量。本サービスは枠を確保しない（docs/project-page-spec.md §2）
  planned_qty   int check (planned_qty is null or planned_qty > 0),
  sort_order    int not null default 0,
  archived_at   timestamptz                    -- 削除ではなくアーカイブ。集計の整合を保つ
);
create index on rewards (project_id) where archived_at is null;

-- ---------------------------------------------------------------------
-- 変更履歴 — 削除できない（docs/project-page-spec.md §6）
-- ---------------------------------------------------------------------

create table project_changes (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  changed_at  timestamptz not null default now(),
  changed_by  uuid references profiles(id),
  field       text not null,                   -- 'goal_amount' / 'reward_price' など
  before_value text,
  after_value  text
);
create index on project_changes (project_id, changed_at);

-- 履歴の UPDATE / DELETE を拒否する
create or replace function reject_change_mutation() returns trigger
language plpgsql as $$
begin
  raise exception '変更履歴は更新・削除できません';
end;
$$;

create trigger project_changes_no_update
  before update or delete on project_changes
  for each row execute function reject_change_mutation();

-- ---------------------------------------------------------------------
-- 支援意向登録
--
-- 支援者はアカウントを持たない（docs/mvp.md §2）。
-- manage_token で自分の登録を確認・変更・取消する。
-- ---------------------------------------------------------------------

create type interest_kind as enum ('watch','intent');   -- 気になる / 支援意向登録
create type exclude_reason as enum
  ('unverified','duplicate_email','duplicate_reward','rate_limited','bot','owner_self','declared_insider');
create type source_class as enum ('owner','shared_audience','search_other');

create table interests (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects(id) on delete cascade,
  kind            interest_kind not null,
  reward_id       uuid references rewards(id),
  -- 平文で保持する。実行者からは見えない（§RLS）
  email           text not null,
  email_norm      text not null,                -- 小文字化・trim 済み。重複判定に使う
  manage_token    text not null unique default encode(gen_random_bytes(24),'hex'),

  -- 認証。メール認証は本人確認ではない（docs/concept.md §7）
  verified_at     timestamptz,

  -- 同意。目的ごとに分けて取得する（docs/risks.md §1.2）
  consent_project_notify  boolean not null default true,
  consent_category_notify boolean not null default false,

  -- 流入元
  source_class    source_class not null default 'search_other',
  source_reported text,
  utm             jsonb,
  referrer_project_id uuid references projects(id),   -- 関連案件枠からの流入

  -- 除外・取消
  excluded_at     timestamptz,
  excluded_reason exclude_reason,
  cancelled_at    timestamptz,
  cancel_reason   text,

  created_at      timestamptz not null default now(),

  -- kind='intent' ならリターン必須、'watch' ならリターンなし
  constraint reward_matches_kind check (
    (kind = 'intent' and reward_id is not null) or
    (kind = 'watch'  and reward_id is null)
  )
);

-- 認証済みメールアドレス単位で1プロジェクト1登録（docs/project-page-spec.md §7.1）
-- 取消済みは対象外にする
create unique index interests_one_per_project
  on interests (project_id, email_norm)
  where cancelled_at is null;

create index on interests (project_id) where excluded_at is null and cancelled_at is null;
create index on interests (email_norm);
create index on interests (manage_token);

-- 不正判定の履歴（docs/project-page-spec.md §7.4）
create table interest_judgements (
  id           bigserial primary key,
  interest_id  uuid not null references interests(id) on delete cascade,
  judged_at    timestamptz not null default now(),
  rule         text not null,
  result       text not null,                 -- 'excluded' / 'kept'
  detail       jsonb
);

-- ---------------------------------------------------------------------
-- 計測の6段階（docs/metrics.md §1）
--
-- 「実支援」は段階6にのみ使う。3〜5と混ぜて集計しない。
-- ---------------------------------------------------------------------

create table notification_deliveries (
  id                    uuid primary key default gen_random_uuid(),
  interest_id           uuid not null references interests(id) on delete cascade,
  project_id            uuid not null references projects(id) on delete cascade,

  -- 公開直前の再確認。応答した人数が北極星指標の母数（docs/metrics.md §2.1）
  reconfirm_sent_at     timestamptz,
  reconfirm_responded_at timestamptz,
  unsubscribed_at       timestamptz,

  -- 段階1・2
  notify_sent_at        timestamptz,
  notify_opened_at      timestamptz,

  -- 段階3：CF遷移。受信者ごとの固有トークン
  transition_token      text unique default encode(gen_random_bytes(16),'hex'),
  cf_transition_at      timestamptz,

  -- 段階4：自己申告支援。実支援額へ合算しない
  self_reported_at      timestamptz,

  -- 段階6：外部CFの正規データとの照合で確認できたもののみ
  verified_backing_at   timestamptz,
  verified_backing_amount bigint,

  unique (interest_id)
);
create index on notification_deliveries (project_id);
create index on notification_deliveries (transition_token);

-- 段階5：実行者による報告。案件単位。実支援額へ合算しない
create table owner_reports (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  reported_at timestamptz not null default now(),
  body        text not null,
  reported_amount bigint
);

-- ---------------------------------------------------------------------
-- 閲覧・露出・回遊
-- ---------------------------------------------------------------------

create table page_views (
  id           bigserial primary key,
  project_id   uuid not null references projects(id) on delete cascade,
  visitor_key  text not null,
  occurred_at  timestamptz not null default now(),
  source_class source_class not null default 'search_other',
  utm          jsonb,
  -- ボット等を除いた有効閲覧かどうか。支援意向率の分母は valid のみ
  is_valid     boolean not null default true
);
create index on page_views (project_id, occurred_at);
create index on page_views (project_id, visitor_key) where is_valid;

create type surface as enum ('newest_list','completion_screen','page_bottom','category_list');

create table impressions (
  id           bigserial primary key,
  project_id   uuid not null references projects(id) on delete cascade,
  surface      surface not null,
  visitor_key  text,
  occurred_at  timestamptz not null default now()
);
create index on impressions (project_id, occurred_at);
create index on impressions (surface, occurred_at);

create table related_clicks (
  id              bigserial primary key,
  from_project_id uuid not null references projects(id) on delete cascade,
  to_project_id   uuid not null references projects(id) on delete cascade,
  surface         surface not null,
  visitor_key     text,
  occurred_at     timestamptz not null default now()
);
create index on related_clicks (from_project_id, surface);
create index on related_clicks (to_project_id);

-- H8 の A/B。訪問者単位で固定する（docs/project-page-spec.md §5.3）
create table ab_assignments (
  visitor_key text not null,
  project_id  uuid not null references projects(id) on delete cascade,
  experiment  text not null default 'related_page_bottom',
  variant     text not null check (variant in ('show','hide')),
  assigned_at timestamptz not null default now(),
  primary key (visitor_key, project_id, experiment)
);

-- ---------------------------------------------------------------------
-- 自動品質チェック・通報
-- ---------------------------------------------------------------------

create type quality_verdict as enum ('pass','needs_revision','blocked');

create table quality_checks (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  checked_at  timestamptz not null default now(),
  verdict     quality_verdict not null,
  failed_items jsonb not null default '[]'::jsonb,
  -- ランダム監査（docs/metrics.md §6）。監査は審査ではなく計測
  audited_at  timestamptz,
  audit_verdict quality_verdict,
  audit_note  text
);
create index on quality_checks (project_id, checked_at desc);

create table abuse_reports (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  reported_at timestamptz not null default now(),
  reason      text not null,
  detail      text,
  reporter_email text,
  resolved_at timestamptz,
  resolution  text
);

create table appeals (
  id          bigserial primary key,
  project_id  uuid not null references projects(id) on delete cascade,
  filed_at    timestamptz not null default now(),
  body        text not null,
  decided_at  timestamptz,
  decision    text                             -- 'upheld' / 'overturned'
);

-- =====================================================================
-- 集計関数
--
-- 実行者には集計値のみを返す。個票は返さない。
-- SECURITY DEFINER は RLS を迂回するため、関数の先頭で必ず所有者を検証する。
-- =====================================================================

create or replace function assert_project_owner(p_project uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null
     or not exists (select 1 from projects where id = p_project and owner_id = auth.uid()) then
    raise exception '権限がありません' using errcode = '42501';
  end if;
end;
$$;

-- 有効ユニーク閲覧数
create or replace function project_valid_views(p_project uuid)
returns bigint language plpgsql stable security definer set search_path = public as $$
declare n bigint;
begin
  perform assert_project_owner(p_project);
  select count(distinct visitor_key) into n
    from page_views where project_id = p_project and is_valid;
  return coalesce(n,0);
end;
$$;

-- 案件ごとの7指標（docs/metrics.md §4）
create or replace function project_metrics(p_project uuid)
returns table (
  valid_views bigint, verified_intents bigint, intent_rate numeric,
  watch_count bigint, watch_rate numeric,
  intent_amount bigint, goal_amount bigint, intent_ratio numeric,
  excluded_count bigint, cancelled_count bigint, category_consent bigint,
  reconfirmed bigint, reconfirm_rate numeric,
  cf_transition_24h bigint, cf_transition_rate numeric
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_views bigint; v_int bigint; v_watch bigint; v_amt bigint; v_goal bigint;
  v_exc bigint; v_can bigint; v_cat bigint; v_rec bigint; v_tr bigint;
  v_launch timestamptz;
begin
  perform assert_project_owner(p_project);

  select count(distinct visitor_key) into v_views
    from page_views where project_id = p_project and is_valid;

  select count(*) filter (where kind='intent'),
         count(*) filter (where kind='watch'),
         count(*) filter (where kind='intent' and consent_category_notify)
    into v_int, v_watch, v_cat
    from interests
   where project_id = p_project and verified_at is not null
     and excluded_at is null and cancelled_at is null;

  select coalesce(sum(r.price),0) into v_amt
    from interests i join rewards r on r.id = i.reward_id
   where i.project_id = p_project and i.kind='intent' and i.verified_at is not null
     and i.excluded_at is null and i.cancelled_at is null;

  select p.goal_amount, p.launched_at into v_goal, v_launch
    from projects p where p.id = p_project;

  select count(*) filter (where excluded_at is not null),
         count(*) filter (where cancelled_at is not null)
    into v_exc, v_can
    from interests where project_id = p_project;

  select count(*) into v_rec
    from notification_deliveries d
    join interests i on i.id = d.interest_id
   where d.project_id = p_project and i.kind='intent'
     and i.verified_at is not null and i.excluded_at is null and i.cancelled_at is null
     and d.reconfirm_responded_at is not null;

  select count(*) into v_tr
    from notification_deliveries d
    join interests i on i.id = d.interest_id
   where d.project_id = p_project and i.kind='intent'
     and i.verified_at is not null and i.excluded_at is null and i.cancelled_at is null
     and d.reconfirm_responded_at is not null
     and d.cf_transition_at is not null
     and v_launch is not null
     and d.cf_transition_at <= v_launch + interval '24 hours';

  valid_views      := coalesce(v_views,0);
  verified_intents := coalesce(v_int,0);
  intent_rate      := case when coalesce(v_views,0)>0 then round(v_int::numeric/v_views*100,1) else 0 end;
  watch_count      := coalesce(v_watch,0);
  watch_rate       := case when coalesce(v_views,0)>0 then round(v_watch::numeric/v_views*100,1) else 0 end;
  intent_amount    := coalesce(v_amt,0);
  goal_amount      := coalesce(v_goal,0);
  intent_ratio     := case when coalesce(v_goal,0)>0 then round(v_amt::numeric/v_goal*100,1) else 0 end;
  excluded_count   := coalesce(v_exc,0);
  cancelled_count  := coalesce(v_can,0);
  category_consent := coalesce(v_cat,0);
  reconfirmed      := coalesce(v_rec,0);
  reconfirm_rate   := case when coalesce(v_int,0)>0 then round(v_rec::numeric/v_int*100,1) else 0 end;
  cf_transition_24h  := coalesce(v_tr,0);
  cf_transition_rate := case when coalesce(v_rec,0)>0 then round(v_tr::numeric/v_rec*100,1) else 0 end;
  return next;
end;
$$;

-- リターン別の登録数
create or replace function project_reward_breakdown(p_project uuid)
returns table (reward_id uuid, reward_name text, price bigint, cnt bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_project_owner(p_project);
  return query
    select r.id, r.name, r.price, count(i.id)
      from rewards r
      left join interests i
        on i.reward_id = r.id and i.kind='intent' and i.verified_at is not null
       and i.excluded_at is null and i.cancelled_at is null
     where r.project_id = p_project
     group by r.id, r.name, r.price, r.sort_order
     order by r.sort_order;
end;
$$;

-- 流入元別の支援意向率
create or replace function project_source_breakdown(p_project uuid)
returns table (src source_class, views bigint, intents bigint, rate numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_project_owner(p_project);
  return query
    select s.src, coalesce(v.n,0), coalesce(i.n,0),
           case when coalesce(v.n,0)>0 then round(coalesce(i.n,0)::numeric/v.n*100,1) else 0 end
      from (select unnest(enum_range(null::source_class)) as src) s
      left join (
        select pv.source_class as src, count(distinct pv.visitor_key) as n
          from page_views pv where pv.project_id = p_project and pv.is_valid group by 1
      ) v on v.src = s.src
      left join (
        select it.source_class as src, count(*) as n from interests it
         where it.project_id = p_project and it.kind='intent' and it.verified_at is not null
           and it.excluded_at is null and it.cancelled_at is null group by 1
      ) i on i.src = s.src;
end;
$$;

-- 登録日時の分布（週ごと）
create or replace function project_signup_distribution(p_project uuid)
returns table (week_start date, cnt bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform assert_project_owner(p_project);
  return query
    select date_trunc('week', created_at)::date, count(*)
      from interests
     where project_id = p_project and kind='intent' and verified_at is not null
       and excluded_at is null and cancelled_at is null
     group by 1 order by 1;
end;
$$;
-- =====================================================================

-- =====================================================================
-- RLS
--
-- 方針：
--   ・interests / notification_deliveries に実行者が直接 SELECT できない
--   ・実行者が見るのは上の集計関数の戻り値のみ
--   ・支援者はアカウントを持たない。manage_token 経由の操作はサーバー側
--     （service_role）で行い、anon には SELECT を許可しない
--   ・検証手順は docs/phase1a/rls.md
-- =====================================================================

-- マスタ。RLS を有効にしないと anon から書き込めてしまうため、読み取り専用にする
alter table categories              enable row level security;
alter table tags                    enable row level security;
alter table profiles                enable row level security;
alter table projects                enable row level security;
alter table project_sections        enable row level security;
alter table project_media           enable row level security;
alter table project_tags            enable row level security;
alter table rewards                 enable row level security;
alter table project_changes         enable row level security;
alter table interests               enable row level security;
alter table interest_judgements     enable row level security;
alter table notification_deliveries enable row level security;
alter table owner_reports           enable row level security;
alter table page_views              enable row level security;
alter table impressions             enable row level security;
alter table related_clicks          enable row level security;
alter table ab_assignments          enable row level security;
alter table quality_checks          enable row level security;
alter table abuse_reports           enable row level security;
alter table appeals                 enable row level security;

-- --- マスタ（読み取りのみ。書き込みは service_role のみ） ---
create policy categories_public_read on categories
  for select to anon, authenticated using (true);
create policy tags_public_read on tags
  for select to anon, authenticated using (true);

-- --- profiles ---
create policy profiles_self on profiles
  for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- --- projects ---
create policy projects_public_read on projects
  for select to anon, authenticated
  using (status in ('listed','launched','closed'));

create policy projects_owner_all on projects
  for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- --- 公開ページに出る付随情報（sections / media / tags / rewards） ---
-- いずれも「掲載中の案件なら誰でも読める」「所有者は自分の案件を全操作できる」

create policy sections_public_read on project_sections
  for select to anon, authenticated
  using (exists (select 1 from projects p
                  where p.id = project_id and p.status in ('listed','launched','closed')));
create policy sections_owner_all on project_sections
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

create policy media_public_read on project_media
  for select to anon, authenticated
  using (exists (select 1 from projects p
                  where p.id = project_id and p.status in ('listed','launched','closed')));
create policy media_owner_all on project_media
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

create policy project_tags_public_read on project_tags
  for select to anon, authenticated
  using (exists (select 1 from projects p
                  where p.id = project_id and p.status in ('listed','launched','closed')));
create policy project_tags_owner_all on project_tags
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

create policy rewards_public_read on rewards
  for select to anon, authenticated
  using (archived_at is null
     and exists (select 1 from projects p
                  where p.id = project_id and p.status in ('listed','launched','closed')));
create policy rewards_owner_all on rewards
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

-- --- 変更履歴 ---
-- 実行者は自分の案件の履歴を読める。書き換えは UPDATE/DELETE トリガで拒否。
-- INSERT はサーバー側（service_role）のみ。
create policy changes_owner_read on project_changes
  for select to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

-- --- 品質チェック結果 ---
create policy quality_owner_read on quality_checks
  for select to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

-- --- 異議申立て ---
create policy appeals_owner on appeals
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

-- --- 実行者報告 ---
create policy owner_reports_owner on owner_reports
  for all to authenticated
  using (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_id and p.owner_id = auth.uid()));

-- =====================================================================
-- ★ ポリシーを一切作らないテーブル ★
--
-- RLS を有効にしてポリシーを作らなければ、anon / authenticated からは
-- 何も見えない。service_role のみが読み書きする。
--
--   interests               … 登録の個票。メールアドレスを含む
--   interest_judgements     … 不正判定の履歴
--   notification_deliveries … 通知と固有トークン
--   page_views              … 閲覧ログ
--   impressions             … 露出ログ
--   related_clicks          … 回遊ログ
--   ab_assignments          … A/B 割当
--   abuse_reports           … 通報（通報者の連絡先を含む）
--
-- 実行者向けの数値は、上の SECURITY DEFINER 集計関数からのみ取得する。
-- これが「メールアドレスを実行者へ渡さない」をDBレベルで担保する仕組み。
-- =====================================================================

-- 集計関数の実行権限
revoke all on function assert_project_owner(uuid)         from public;
revoke all on function project_valid_views(uuid)          from public;
revoke all on function project_metrics(uuid)              from public;
revoke all on function project_reward_breakdown(uuid)     from public;
revoke all on function project_source_breakdown(uuid)     from public;
revoke all on function project_signup_distribution(uuid)  from public;

grant execute on function project_valid_views(uuid)         to authenticated;
grant execute on function project_metrics(uuid)             to authenticated;
grant execute on function project_reward_breakdown(uuid)    to authenticated;
grant execute on function project_source_breakdown(uuid)    to authenticated;
grant execute on function project_signup_distribution(uuid) to authenticated;


-- =====================================================================
-- 初期データ
-- =====================================================================

insert into categories (id, name_ja, sort_order) values
  ('living',     '生活雑貨・インテリア',   10),
  ('gadget',     'ガジェット・家電',       20),
  ('stationery', '文具・ステーショナリー', 30),
  ('kitchen',    'キッチン・調理',         40),
  ('outdoor',    'アウトドア',             50)
on conflict (id) do nothing;
