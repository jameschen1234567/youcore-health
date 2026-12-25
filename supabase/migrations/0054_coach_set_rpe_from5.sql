-- 0054：教練課每組 RPE 下限由 6 放寬為 5（和自主訓練一致），每 0.5 一格；舊資料不受影響
alter table public.training_sets
  drop constraint training_sets_rpe_check,
  add constraint training_sets_rpe_check check (rpe between 5 and 10 and rpe * 2 = floor(rpe * 2));
