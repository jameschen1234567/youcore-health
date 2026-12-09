-- 0046：動作分析（深蹲／站姿肩推／硬舉）
-- 影片只在教練的瀏覽器裡跑 MediaPipe，不上傳；這裡只存量出來的數字、教練勾選與備註。
-- 第一版只有管理員看得到（門檻還沒定，先不給客人看）。

create table public.motion_analyses (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  exercise    text not null check (exercise in ('squat', 'press', 'deadlift')),
  view        text not null check (view in ('side', 'front')),
  recorded_on date not null default (now() at time zone 'Asia/Taipei')::date,
  load_kg     numeric(5,1) check (load_kg between 0 and 500),
  reps        jsonb not null default '[]'::jsonb,   -- 每一下的數字
  summary     jsonb not null default '{}'::jsonb,   -- 各項中位數、比例尺來源、模型
  checks      jsonb not null default '{}'::jsonb,   -- 量不到、由教練勾選的項目
  note        text check (char_length(note) <= 1000),
  created_at  timestamptz not null default now()
);
create index motion_analyses_profile on public.motion_analyses (profile_id, recorded_on desc);

alter table public.motion_analyses enable row level security;
create policy motion_admin_all on public.motion_analyses for all
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.motion_analyses to authenticated, service_role;
