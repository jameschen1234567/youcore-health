-- 0045：客人可補填／修改近 1 年（365 天）的安靜心跳（原本只能近 7 天），仍不能填未來

drop policy resting_hr_insert on public.resting_hr;
create policy resting_hr_insert on public.resting_hr for insert
  with check (public.is_admin() or (profile_id = auth.uid()
    and measured_on <= (now() at time zone 'Asia/Taipei')::date
    and measured_on >= (now() at time zone 'Asia/Taipei')::date - 365));

drop policy resting_hr_update on public.resting_hr;
create policy resting_hr_update on public.resting_hr for update
  using (profile_id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (profile_id = auth.uid()
    and measured_on <= (now() at time zone 'Asia/Taipei')::date
    and measured_on >= (now() at time zone 'Asia/Taipei')::date - 365));
