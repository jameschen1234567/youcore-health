-- 0040：內容新增「更新公告」類型（Notion 類型＝更新公告 → type 'notice'）
--   App「最新消息」列出 30 天內的新文章、新短影音與更新公告；已讀紀錄存在客人手機瀏覽器，不進資料庫
do $$
declare c record;
begin
  -- 拿掉原本限制 type 的 check（不論名稱）
  for c in
    select conname from pg_constraint
    where conrelid = 'public.content_items'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%article%'
  loop
    execute format('alter table public.content_items drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.content_items add constraint content_items_type_check
  check (type in ('article', 'video', 'brand', 'notice'));
