-- 0053：自主訓練加選填的 RPE／心跳（全部可留空，舊資料不動）
-- 每組 RPE 5～10（每 0.5 一格）；教練課的 training_sets 是 6～10，客人端多開放到 5。
-- 每組心跳＝做完那一組當下；非重訓類型記整次的平均／最高心跳。範圍與 liff/src/lib/heart.js 的 HR_RANGE 一致。
alter table public.self_workout_sets
  add column rpe numeric(3,1) check (rpe between 5 and 10 and rpe * 2 = floor(rpe * 2)),
  add column hr  smallint     check (hr between 40 and 230);

alter table public.self_workouts
  add column avg_hr smallint check (avg_hr between 40 and 230),
  add column max_hr smallint check (max_hr between 40 and 230),
  add constraint self_workouts_hr_order check (max_hr is null or avg_hr is null or max_hr >= avg_hr);
