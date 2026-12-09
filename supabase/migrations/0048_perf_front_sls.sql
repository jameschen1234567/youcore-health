-- 0048：快速檢測加「正面拍（左右不對稱）」與「單腳站」
-- view：side＝側拍（高度、速度）、front＝正拍（膝內夾、骨盆、軀幹、質心左右偏移）
-- opts：單腳站的支撐腳（L/R）、睜眼／閉眼、目標秒數（10／30）

alter table public.perf_tests
  add column view text not null default 'side' check (view in ('side', 'front')),
  add column opts jsonb not null default '{}'::jsonb;

alter table public.perf_tests drop constraint perf_tests_test_check;
alter table public.perf_tests add constraint perf_tests_test_check
  check (test in ('cmj', 'sj', 'dj', 'sts', 'sts_rep', 'stepup', 'sls'));
