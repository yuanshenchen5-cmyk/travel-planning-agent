-- 旅绘 AI · Supabase 初始化脚本
-- 使用方式：Supabase Dashboard → SQL Editor → 新建查询 → 粘贴执行
-- 说明：行程明细存放在 trip_plans.trip JSONB 中，暂不拆表。

create table if not exists public.trip_plans (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  travelers integer not null default 1 check (travelers > 0),
  budget integer not null default 0 check (budget >= 0),
  preferences jsonb not null default '[]'::jsonb,
  pace text not null default 'standard',
  status text not null default 'saved',
  summary text,
  cover_gradient text,
  trip jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trip_plans_user_created_idx
  on public.trip_plans (user_id, created_at desc);

create table if not exists public.planner_runs (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id text not null,
  plan_id text,
  destination text not null,
  provider text not null,
  model text,
  mode text,
  latency_ms integer not null default 0,
  status text not null,
  error_code text,
  error_message text,
  retryable boolean,
  attempt integer not null default 1,
  request jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists planner_runs_user_created_idx
  on public.planner_runs (user_id, created_at desc);

create index if not exists planner_runs_task_idx
  on public.planner_runs (task_id);

-- 自动维护 updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trip_plans_set_updated_at on public.trip_plans;
create trigger trip_plans_set_updated_at
  before update on public.trip_plans
  for each row execute function public.set_updated_at();

-- 开启 RLS
alter table public.trip_plans enable row level security;
alter table public.planner_runs enable row level security;

-- 显式授予登录用户表权限（RLS 只负责行级过滤，不负责表权限）
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.trip_plans to authenticated;
grant select, insert, update, delete on public.planner_runs to authenticated;

-- trip_plans：只能读写自己的计划
drop policy if exists "trip_plans_select_own" on public.trip_plans;
create policy "trip_plans_select_own"
  on public.trip_plans for select
  using (auth.uid() = user_id);

drop policy if exists "trip_plans_insert_own" on public.trip_plans;
create policy "trip_plans_insert_own"
  on public.trip_plans for insert
  with check (auth.uid() = user_id);

drop policy if exists "trip_plans_update_own" on public.trip_plans;
create policy "trip_plans_update_own"
  on public.trip_plans for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "trip_plans_delete_own" on public.trip_plans;
create policy "trip_plans_delete_own"
  on public.trip_plans for delete
  using (auth.uid() = user_id);

-- planner_runs：只能读写自己的运行记录
drop policy if exists "planner_runs_select_own" on public.planner_runs;
create policy "planner_runs_select_own"
  on public.planner_runs for select
  using (auth.uid() = user_id);

drop policy if exists "planner_runs_insert_own" on public.planner_runs;
create policy "planner_runs_insert_own"
  on public.planner_runs for insert
  with check (auth.uid() = user_id);

drop policy if exists "planner_runs_update_own" on public.planner_runs;
create policy "planner_runs_update_own"
  on public.planner_runs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "planner_runs_delete_own" on public.planner_runs;
create policy "planner_runs_delete_own"
  on public.planner_runs for delete
  using (auth.uid() = user_id);
