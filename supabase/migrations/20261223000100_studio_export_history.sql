-- 3D Studio: ghi lại ai đã xuất ảnh (tải PNG, sao chép, kéo thả).
-- Chỉ ghi qua log_studio_export(): người xuất lấy từ auth.uid() nên trình duyệt không ghi hộ tên người khác được.
-- Khách chưa đăng nhập được ghi với user_id = null. Chỉ admin xem được.
begin;

create table public.studio_export_logs (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users(id) on delete set null,
  model_name  text not null check (char_length(model_name) between 1 and 120),
  method      text not null check (method in ('download', 'copy', 'drag')),
  size_px     integer not null check (size_px between 1 and 16384),
  transparent boolean not null,
  created_at  timestamptz not null default now()
);
create index studio_export_logs_created_idx on public.studio_export_logs (created_at desc);
create index studio_export_logs_user_idx on public.studio_export_logs (user_id, created_at desc);

alter table public.studio_export_logs enable row level security;
revoke all on public.studio_export_logs from public, anon, authenticated;

create function public.log_studio_export(p_model_name text, p_method text, p_size_px integer, p_transparent boolean)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  -- Chống spam: tối đa 30 dòng/phút cho mỗi thành viên, 60 dòng/phút cho tất cả khách cộng lại.
  if (select count(*) from public.studio_export_logs l
       where l.user_id is not distinct from v_uid
         and l.created_at > now() - interval '1 minute') >= (case when v_uid is null then 60 else 30 end) then
    return;
  end if;

  insert into public.studio_export_logs (user_id, model_name, method, size_px, transparent)
  values (v_uid, coalesce(nullif(left(btrim(p_model_name), 120), ''), 'Không rõ'), p_method, p_size_px, coalesce(p_transparent, false));
end
$$;

create function public.admin_list_studio_exports(p_page integer default 1, p_page_size integer default 50)
returns table (
  id bigint,
  created_at timestamptz,
  user_id uuid,
  member_name text,
  email text,
  model_name text,
  method text,
  size_px integer,
  transparent boolean,
  total_count bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_page_size integer := least(greatest(coalesce(p_page_size, 50), 1), 100);
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;

  return query
    select l.id, l.created_at, l.user_id,
           nullif(p.full_name, '')::text,
           u.email::text,
           l.model_name, l.method, l.size_px, l.transparent,
           count(*) over()
      from public.studio_export_logs l
      left join public.profiles p on p.id = l.user_id
      left join auth.users u on u.id = l.user_id
     order by l.created_at desc, l.id desc
     offset ((v_page - 1) * v_page_size)
     limit v_page_size;
end
$$;

revoke all on function public.log_studio_export(text, text, integer, boolean) from public, anon, authenticated;
revoke all on function public.admin_list_studio_exports(integer, integer) from public, anon, authenticated;
grant execute on function public.log_studio_export(text, text, integer, boolean) to anon, authenticated;
grant execute on function public.admin_list_studio_exports(integer, integer) to authenticated;

commit;
