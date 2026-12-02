-- 3D Studio: khung UV (SVG) hiển thị đè lên khung căn nhãn, mỗi mẫu chai một khung.
-- Ai cũng đọc được; chỉ admin (public.is_admin()) được tải lên, thay hoặc xóa.
begin;

create table public.studio_uv_templates (
  model_id    text primary key check (char_length(btrim(model_id)) between 1 and 80),
  svg         text not null check (char_length(svg) between 50 and 500000 and svg like '%<svg%'),
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger trg_studio_uv_templates_updated
  before update on public.studio_uv_templates
  for each row execute function public.set_updated_at();

alter table public.studio_uv_templates enable row level security;

revoke all on public.studio_uv_templates from anon, authenticated;
grant select on public.studio_uv_templates to anon, authenticated;
grant insert (model_id, svg) on public.studio_uv_templates to authenticated;
grant update (svg) on public.studio_uv_templates to authenticated;
grant delete on public.studio_uv_templates to authenticated;

create policy studio_uv_templates_read on public.studio_uv_templates
  for select to anon, authenticated
  using (true);

create policy studio_uv_templates_admin_insert on public.studio_uv_templates
  for insert to authenticated
  with check ((select public.is_admin()));

create policy studio_uv_templates_admin_update on public.studio_uv_templates
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy studio_uv_templates_admin_delete on public.studio_uv_templates
  for delete to authenticated
  using ((select public.is_admin()));

commit;
