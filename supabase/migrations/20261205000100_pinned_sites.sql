-- Tiện ích "Ghim trang web": mỗi tài khoản có danh sách link riêng, đồng bộ trên mọi thiết bị.
-- Người khác không đọc hay ghi được dữ liệu của bạn.

begin;

create table if not exists public.pinned_sites (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url        text not null check (char_length(url) <= 2048 and url ~* '^https?://'),
  title      text not null check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, url)
);

create index if not exists pinned_sites_owner_idx on public.pinned_sites (user_id, created_at desc);

alter table public.pinned_sites enable row level security;

revoke all on public.pinned_sites from public, anon, authenticated;
grant select, insert, delete on public.pinned_sites to authenticated;
grant update (title) on public.pinned_sites to authenticated;

drop policy if exists pinned_sites_select on public.pinned_sites;
drop policy if exists pinned_sites_insert on public.pinned_sites;
drop policy if exists pinned_sites_update on public.pinned_sites;
drop policy if exists pinned_sites_delete on public.pinned_sites;

create policy pinned_sites_select on public.pinned_sites
  for select to authenticated using (user_id = (select auth.uid()));
create policy pinned_sites_insert on public.pinned_sites
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy pinned_sites_update on public.pinned_sites
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy pinned_sites_delete on public.pinned_sites
  for delete to authenticated using (user_id = (select auth.uid()));

commit;
