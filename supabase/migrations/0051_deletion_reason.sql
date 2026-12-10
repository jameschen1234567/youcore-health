-- 客戶申請刪除資料時要填原因（2026-12-11）。舊申請保持 null。
alter table public.deletion_requests
  add column if not exists reason text
  check (reason is null or char_length(reason) between 1 and 400);
