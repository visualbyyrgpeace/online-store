-- Tiện ích "Học tiếng Anh": lưu tiến độ học (từ đã thuộc / chưa thuộc) và nghĩa do admin tự điền.
-- Mỗi admin có đúng một dòng riêng; người khác không đọc hay ghi được.

begin;

create table if not exists public.english_progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (octet_length(data::text) <= 2000000),
  updated_at timestamptz not null default now()
);

alter table public.english_progress enable row level security;

revoke all on public.english_progress from public, anon;
grant select, insert, update, delete on public.english_progress to authenticated;

drop policy if exists english_progress_select on public.english_progress;
drop policy if exists english_progress_insert on public.english_progress;
drop policy if exists english_progress_update on public.english_progress;
drop policy if exists english_progress_delete on public.english_progress;

create policy english_progress_select on public.english_progress
  for select to authenticated using ((select public.is_admin()) and user_id = (select auth.uid()));
create policy english_progress_insert on public.english_progress
  for insert to authenticated with check ((select public.is_admin()) and user_id = (select auth.uid()));
create policy english_progress_update on public.english_progress
  for update to authenticated using ((select public.is_admin()) and user_id = (select auth.uid()))
  with check ((select public.is_admin()) and user_id = (select auth.uid()));
create policy english_progress_delete on public.english_progress
  for delete to authenticated using ((select public.is_admin()) and user_id = (select auth.uid()));

commit;
