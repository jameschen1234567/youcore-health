-- 0049：動作分析擴充：臥推、划船、弓箭步、保加利亞分腿蹲＋器材（槓鈴／啞鈴／繩索／徒手）

alter table public.motion_analyses drop constraint motion_analyses_exercise_check;
alter table public.motion_analyses add constraint motion_analyses_exercise_check
  check (exercise in ('squat', 'press', 'deadlift', 'bench', 'row', 'lunge', 'bss'));

alter table public.motion_analyses
  add column equipment text not null default 'barbell' check (equipment in ('barbell', 'dumbbell', 'cable', 'bodyweight'));
