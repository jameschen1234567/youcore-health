-- 0047：快速檢測（熱身後身體狀況）：CMJ／SJ／Drop Jump／坐到站（單次、連續）／連續登階
-- 影片只在教練瀏覽器裡分析，不上傳；只存數字。教練新增，客人可以看自己的（訓練頁「身體指標」）。

create table public.perf_tests (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  test        text not null check (test in ('cmj', 'sj', 'dj', 'sts', 'sts_rep', 'stepup')),
  tested_on   date not null default (now() at time zone 'Asia/Taipei')::date,
  box_cm      numeric(4,1) check (box_cm between 0 and 120),   -- DJ 跳台／登階台階高度
  trials      jsonb not null default '[]'::jsonb,              -- 每一跳／每一下
  best        jsonb not null default '{}'::jsonb,              -- 最佳一跳或連續型彙總
  info        jsonb not null default '{}'::jsonb,              -- 比例尺、時間倍率、格數、提醒
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index perf_tests_profile on public.perf_tests (profile_id, tested_on);

alter table public.perf_tests enable row level security;
create policy perf_tests_select on public.perf_tests for select
  using (profile_id = auth.uid() or public.is_admin());
create policy perf_tests_admin_write on public.perf_tests for insert
  with check (public.is_admin());
create policy perf_tests_admin_update on public.perf_tests for update
  using (public.is_admin()) with check (public.is_admin());
create policy perf_tests_admin_delete on public.perf_tests for delete
  using (public.is_admin());
grant select, insert, update, delete on public.perf_tests to authenticated, service_role;
