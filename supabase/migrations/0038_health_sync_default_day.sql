-- 0038：捷徑簡化 — 沒給日期（或空白）就用台北今天，捷徑可以省掉「格式化日期」這一步
-- 其他規則與 0037 相同。
create or replace function public.health_sync(
  p_token text, p_day text default null, p_steps text default null, p_active_kcal text default null, p_rhr text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  pid uuid; mem boolean; nut boolean; d date;
  s int := public.health_sync_num(p_steps); k int := public.health_sync_num(p_active_kcal); r int := public.health_sync_num(p_rhr);
  saved text[] := '{}';
begin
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
    if s is not null or k is not null then
      insert into public.daily_activity (profile_id, day, steps, active_kcal, source) values (pid, d, s, k, 'shortcut')
      on conflict (profile_id, day) do update set
        steps = coalesce(excluded.steps, daily_activity.steps),
        active_kcal = coalesce(excluded.active_kcal, daily_activity.active_kcal),
        source = 'shortcut';
      saved := saved || 'activity'::text;
    end if;
  end if;

  update public.health_sync_tokens set last_sync_at = now() where profile_id = pid;
  return jsonb_build_object('ok', true, 'day', d, 'saved', saved);
end $$;

revoke all on function public.health_sync(text, text, text, text, text) from public;
grant execute on function public.health_sync(text, text, text, text, text) to anon, authenticated;
