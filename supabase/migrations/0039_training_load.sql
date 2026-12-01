-- 0039：訓練負荷 — 教練課加整體 RPE（session RPE），以及「分享訓練負荷給客人」開關
-- 內在負荷 sRPE load = 分鐘 × session RPE（Foster et al., 2001，CR-10 0–10）；外在負荷 Volume Load = Σ 重量 × 次數。計算在前端。

-- ── 教練課整體 RPE（教練填；下課後約 30 分鐘問客人） ──────────────────────
alter table public.training_sessions add column session_rpe smallint check (session_rpe between 0 and 10);

-- ── 分享訓練負荷（只有管理員能改；預設不分享） ──────────────────────────
alter table public.profiles add column share_load boolean not null default false;
grant update (share_load) on public.profiles to authenticated;

create or replace function public.guard_share_load()
returns trigger language plpgsql as $$
begin
  if new.share_load is distinct from old.share_load
     and current_user = 'authenticated' and not public.is_admin() then
    raise exception 'share_load can only be changed by admin';
  end if;
  return new;
end $$;
create trigger profiles_share_load_guard before update on public.profiles
  for each row execute function public.guard_share_load();
