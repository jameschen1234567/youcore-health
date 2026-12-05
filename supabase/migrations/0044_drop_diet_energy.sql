-- 0044：拿掉「膳食能量」同步（James 決定攝取只算宥芯 App 記的飲食）
-- health_sync 仍接受 p_diet_kcal（已分享的捷徑會傳），但不再存。

alter table public.daily_activity drop constraint daily_activity_check;
alter table public.daily_activity drop column diet_kcal;
alter table public.daily_activity add constraint daily_activity_check
  check (steps is not null or active_kcal is not null or resting_kcal is not null);

create or replace function public.health_sync(
  p_token text, p_day text default null, p_steps text default null, p_active_kcal text default null, p_rhr text default null,
  p_resting_kcal text default null, p_diet_kcal text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  pid uuid; mem boolean; nut boolean; d date;
  s int := public.health_sync_num(p_steps); k int := public.health_sync_num(p_active_kcal); r int := public.health_sync_num(p_rhr);
  rk int := public.health_sync_num(p_resting_kcal);
  saved text[] := '{}';
begin
  -- p_diet_kcal：舊捷徑相容用，不處理
  if nullif(trim(coalesce(p_day, '')), '') is null then d := public.taipei_today();
  else begin d := substr(trim(p_day), 1, 10)::date; exception when others then d := null; end;
  end if;
  select t.profile_id, p.member_no is not null, p.member_no is not null and p.nutrition_enabled
    into pid, mem, nut
    from public.health_sync_tokens t join public.profiles p on p.id = t.profile_id
   where t.token_hash = public.health_sync_hash(coalesce(p_token, ''));
  if pid is null then raise exception '同步碼無效，請到 App 重新產生'; end if;
  if not mem then raise exception '目前不是會員，無法同步'; end if;
  if d is null or d > public.taipei_today() or d < public.taipei_today() - 7 then
    raise exception '日期需在 7 天內（格式 yyyy-MM-dd）';
  end if;

  if r between 30 and 120 then
    insert into public.resting_hr (profile_id, measured_on, bpm, source) values (pid, d, r, 'shortcut')
    on conflict (profile_id, measured_on) do update set bpm = excluded.bpm, source = 'shortcut';
    saved := saved || 'rhr'::text;
  end if;

  if nut then
    if not (s between 0 and 100000) then s := null; end if;
    if not (k between 0 and 5000) then k := null; end if;
    if not (rk between 300 and 5000) then rk := null; end if;  -- 沒戴手錶時常是 0 或很小，不收
    if s is not null or k is not null or rk is not null then
      insert into public.daily_activity (profile_id, day, steps, active_kcal, resting_kcal, source)
      values (pid, d, s, k, rk, 'shortcut')
      on conflict (profile_id, day) do update set
        steps = coalesce(excluded.steps, daily_activity.steps),
        active_kcal = coalesce(excluded.active_kcal, daily_activity.active_kcal),
        resting_kcal = coalesce(excluded.resting_kcal, daily_activity.resting_kcal),
        source = 'shortcut';
      saved := saved || 'activity'::text;
      if rk is not null then saved := saved || 'resting'::text; end if;
    end if;
  end if;

  update public.health_sync_tokens set last_sync_at = now() where profile_id = pid;
  return jsonb_build_object('ok', true, 'day', d, 'saved', saved);
end $$;
