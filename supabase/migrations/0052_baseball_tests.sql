-- 0052：棒球員身體檢測（體組成、柔軟度、肌力、爆發力、對稱性、關節活動度）
-- 教練手填，客人可以看自己的（/baseball）。衍生值（總旋轉、N/kg、比值、百分位）在前端算，不存。
-- 常模與出處：liff/src/lib/baseballNorms.js、docs/baseball_assessment_literature.md
-- 欄位範圍與 liff/src/lib/baseball.js 的 INPUTS 一致，改一邊要改另一邊。
-- t＝投球側、n＝非投球側；r／l＝右／左。

create table public.baseball_tests (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  tested_on    date not null default (now() at time zone 'Asia/Taipei')::date,
  position     text not null check (position in ('pitcher', 'catcher', 'position')),
  throw_hand   text not null check (throw_hand in ('R', 'L')),
  hip_method   text check (hip_method in ('supine90', 'prone')),
  -- 體組成（存檔當下的快照，預設帶入最近一筆體組成紀錄）
  weight_kg    numeric(5,1) check (weight_kg between 30 and 250),
  fat_pct      numeric(5,1) check (fat_pct between 2 and 60),
  muscle_kg    numeric(5,1) check (muscle_kg between 10 and 80),
  -- 柔軟度
  sit_reach_cm numeric(5,1) check (sit_reach_cm between -40 and 60),
  -- 肌力
  grip_r       numeric(5,1) check (grip_r between 1 and 150),
  grip_l       numeric(5,1) check (grip_l between 1 and 150),
  str_ir_t     numeric(5,1) check (str_ir_t between 10 and 800),
  str_ir_n     numeric(5,1) check (str_ir_n between 10 and 800),
  str_er_t     numeric(5,1) check (str_er_t between 10 and 800),
  str_er_n     numeric(5,1) check (str_er_n between 10 and 800),
  nhe_r        numeric(5,1) check (nhe_r between 50 and 1200),
  nhe_l        numeric(5,1) check (nhe_l between 50 and 1200),
  -- 爆發力
  cmj_cm       numeric(5,1) check (cmj_cm between 5 and 120),
  mb_kg        numeric(5,1) check (mb_kg between 0.5 and 20),
  mb_r         numeric(5,1) check (mb_r between 0.5 and 40),
  mb_l         numeric(5,1) check (mb_l between 0.5 and 40),
  -- 關節活動度（度）
  sh_er_t      numeric(5,1) check (sh_er_t between 30 and 200),
  sh_er_n      numeric(5,1) check (sh_er_n between 30 and 200),
  sh_ir_t      numeric(5,1) check (sh_ir_t between 0 and 120),
  sh_ir_n      numeric(5,1) check (sh_ir_n between 0 and 120),
  hip_ir_r     numeric(5,1) check (hip_ir_r between 0 and 90),
  hip_ir_l     numeric(5,1) check (hip_ir_l between 0 and 90),
  hip_er_r     numeric(5,1) check (hip_er_r between 0 and 90),
  hip_er_l     numeric(5,1) check (hip_er_l between 0 and 90),
  note         text check (char_length(note) <= 1000),
  created_at   timestamptz not null default now(),
  -- 有填髖關節就要選量法（不同量法常模不同）
  constraint baseball_tests_hip_method_needed check (
    hip_method is not null or (hip_ir_r is null and hip_ir_l is null and hip_er_r is null and hip_er_l is null)
  )
);
create index baseball_tests_profile on public.baseball_tests (profile_id, tested_on);

alter table public.baseball_tests enable row level security;
create policy baseball_tests_select on public.baseball_tests for select
  using (profile_id = auth.uid() or public.is_admin());
create policy baseball_tests_admin_insert on public.baseball_tests for insert
  with check (public.is_admin());
create policy baseball_tests_admin_update on public.baseball_tests for update
  using (public.is_admin()) with check (public.is_admin());
create policy baseball_tests_admin_delete on public.baseball_tests for delete
  using (public.is_admin());
grant select, insert, update, delete on public.baseball_tests to authenticated, service_role;
