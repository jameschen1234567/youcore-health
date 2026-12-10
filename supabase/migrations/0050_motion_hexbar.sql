-- 0050：動作分析加六角槓硬舉（hexbar），器材加六角槓

alter table public.motion_analyses drop constraint motion_analyses_exercise_check;
alter table public.motion_analyses add constraint motion_analyses_exercise_check
  check (exercise in ('squat', 'press', 'deadlift', 'hexbar', 'bench', 'row', 'lunge', 'bss'));

alter table public.motion_analyses drop constraint motion_analyses_equipment_check;
alter table public.motion_analyses add constraint motion_analyses_equipment_check
  check (equipment in ('barbell', 'hexbar', 'dumbbell', 'cable', 'bodyweight'));
