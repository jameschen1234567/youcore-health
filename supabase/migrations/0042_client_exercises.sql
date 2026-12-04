-- 0042：客人自主重訓可自己新增動作（只有自己看得到，不混進教練的動作清單）
-- exercises.owner_id：null = 正式清單（內建＋教練新增）；有值 = 該客人自訂

alter table public.exercises add column owner_id uuid references public.profiles(id) on delete cascade;
alter table public.exercises drop constraint exercises_name_key;
create unique index exercises_name_global on public.exercises (name) where owner_id is null;
create unique index exercises_name_owner on public.exercises (owner_id, name) where owner_id is not null;

-- 看得到：正式清單＋自己的；管理員全部
drop policy exercises_select on public.exercises;
create policy exercises_select on public.exercises for select
  using (owner_id is null or owner_id = auth.uid() or public.is_admin());

-- 自主訓練的組數只能用看得到的動作
drop policy self_sets_insert on public.self_workout_sets;
create policy self_sets_insert on public.self_workout_sets for insert with check (
  public.is_member()
  and exists (select 1 from public.self_workouts w where w.id = workout_id and w.profile_id = auth.uid())
  and exists (select 1 from public.exercises e where e.id = exercise_id and (e.owner_id is null or e.owner_id = auth.uid())));

-- 客人新增動作：同名的正式動作或自己已有的就直接用；每人最多 50 個
create or replace function public.self_exercise_add(p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'); r public.exercises; cnt int;
begin
  if auth.uid() is null or not public.is_member() then raise exception '只有會員可以新增動作'; end if;
  if char_length(n) < 1 or char_length(n) > 30 then raise exception '動作名稱請填 1～30 字'; end if;
  select * into r from public.exercises where name = n and owner_id is null;
  if found then return to_jsonb(r); end if;
  select * into r from public.exercises where name = n and owner_id = auth.uid();
  if found then return to_jsonb(r); end if;
  select count(*) into cnt from public.exercises where owner_id = auth.uid();
  if cnt >= 50 then raise exception '自訂動作最多 50 個'; end if;
  insert into public.exercises (name, category, is_custom, sort_order, owner_id)
  values (n, 'other', true, 2000, auth.uid()) returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.self_exercise_add(text) from public, anon;
grant execute on function public.self_exercise_add(text) to authenticated;
