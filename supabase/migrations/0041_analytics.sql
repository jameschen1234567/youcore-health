-- 0041：匿名使用分析（頁面瀏覽、區塊看過、點擊與熱區座標）
-- 隱私：不記 LINE 帳號、不記 profile；只記隨機裝置碼（手機瀏覽器產生）＋身分類別（會員／非會員／未登入）。
-- 管理員自己的操作與後台頁面一律不記。資料保留 180 天，每天自動刪除過期資料。

create table public.analytics_events (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  day     date not null default public.taipei_today(),
  device  text not null check (device ~ '^[0-9a-f-]{8,40}$'),
  seg     text not null check (seg in ('member', 'client', 'guest')),
  kind    text not null check (kind in ('view', 'section', 'click', 'leave')),
  path    text not null check (char_length(path) between 1 and 100),
  target  text check (char_length(target) <= 80),
  label   text check (char_length(label) <= 80),
  ms      int check (ms between 0 and 3600000),
  x       real check (x between 0 and 1),
  y       real check (y between 0 and 1)
);
create index analytics_events_day on public.analytics_events (day, kind, path);
create index analytics_events_device_day on public.analytics_events (device, day);

alter table public.analytics_events enable row level security;
create policy analytics_events_admin on public.analytics_events for select using (public.is_admin());
revoke all on public.analytics_events from anon, authenticated;
grant select on public.analytics_events to authenticated;
grant all on public.analytics_events to service_role;

-- 寫入：前端每 10 秒或離開頁面時批次送出（最多 50 筆）。身分類別由伺服器判斷，不信任前端。
create or replace function public.analytics_log(p_device text, p_events jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  s text; n int := 0; e jsonb; today_count int;
begin
  if p_device is null or p_device !~ '^[0-9a-f-]{8,40}$' then return 0; end if;
  if jsonb_typeof(p_events) <> 'array' then return 0; end if;
  if auth.uid() is null then s := 'guest';
  else
    select case when role = 'admin' then null when member_no is not null then 'member' else 'client' end
      into s from public.profiles where id = auth.uid();
    if s is null then return 0; end if; -- 管理員或找不到 profile：不記
  end if;
  -- 防灌水：同一裝置一天最多 3000 筆
  select count(*) into today_count from public.analytics_events where device = p_device and day = public.taipei_today();
  if today_count >= 3000 then return 0; end if;

  for e in select value from jsonb_array_elements(p_events) limit 50 loop
    begin
      if coalesce(e->>'path', '') like '/admin%' then continue; end if;
      insert into public.analytics_events (device, seg, kind, path, target, label, ms, x, y)
      values (p_device, s, e->>'kind', left(e->>'path', 100), left(e->>'target', 80), left(e->>'label', 80),
        nullif(e->>'ms', '')::int, nullif(e->>'x', '')::real, nullif(e->>'y', '')::real);
      n := n + 1;
    exception when others then null; -- 單筆格式不對就略過，不影響其他筆
    end;
  end loop;
  return n;
end $$;

-- 後台統計：期間內頁面、區塊（看過／點擊）排行。p_seg：all / member / client / guest
create or replace function public.analytics_summary(p_days int default 30, p_seg text default 'all')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since date := public.taipei_today() - greatest(1, least(p_days, 180)) + 1; out jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  with ev as (
    select * from public.analytics_events where day >= since and (p_seg = 'all' or seg = p_seg)
  ),
  pages as (
    select path, count(*) filter (where kind = 'view') as views,
      count(distinct device) filter (where kind = 'view') as people,
      round(avg(ms) filter (where kind = 'leave'))::int as avg_ms
    from ev group by path
  ),
  items as (
    select path, target, max(label) as label,
      count(*) filter (where kind = 'section') as seen, count(distinct device) filter (where kind = 'section') as seen_people,
      count(*) filter (where kind = 'click') as clicks, count(distinct device) filter (where kind = 'click') as click_people
    from ev where kind in ('section', 'click') and target is not null group by path, target
  ),
  totals as (
    select count(distinct device) as people, count(*) filter (where kind = 'view') as views,
      count(*) filter (where kind = 'click') as clicks from ev
  )
  select jsonb_build_object(
    'since', since,
    'totals', (select to_jsonb(t) from totals t),
    'pages', coalesce((select jsonb_agg(to_jsonb(p) order by p.views desc) from pages p where p.views > 0), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.clicks desc, i.seen desc) from (select * from items order by clicks desc, seen desc limit 300) i), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- 熱區：某頁的點擊座標（最多 3000 點）與各元素點擊數
create or replace function public.analytics_heat(p_path text, p_days int default 30, p_seg text default 'all')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare since date := public.taipei_today() - greatest(1, least(p_days, 180)) + 1;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return jsonb_build_object(
    'points', coalesce((select jsonb_agg(jsonb_build_array(x, y)) from (
      select x, y from public.analytics_events
      where day >= since and kind = 'click' and path = p_path and x is not null and (p_seg = 'all' or seg = p_seg)
      order by at desc limit 3000) q), '[]'::jsonb),
    'targets', coalesce((select jsonb_object_agg(target, c) from (
      select target, count(*) as c from public.analytics_events
      where day >= since and kind = 'click' and path = p_path and target is not null and (p_seg = 'all' or seg = p_seg)
      group by target) q), '{}'::jsonb)
  );
end $$;

revoke all on function public.analytics_log(text, jsonb) from public;
grant execute on function public.analytics_log(text, jsonb) to anon, authenticated;
revoke all on function public.analytics_summary(int, text) from public, anon;
grant execute on function public.analytics_summary(int, text) to authenticated;
revoke all on function public.analytics_heat(text, int, text) from public, anon;
grant execute on function public.analytics_heat(text, int, text) to authenticated;

-- 每天台北 04:10 刪除 180 天前的資料
select cron.schedule('analytics-retention', '10 20 * * *',
  $$delete from public.analytics_events where day < public.taipei_today() - 180$$);
