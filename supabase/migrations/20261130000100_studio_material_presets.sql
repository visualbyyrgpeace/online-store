-- 3D Studio: thư viện vật liệu chỉnh sẵn (Nước / Nhựa / Thủy tinh / Nắp).
-- Admin chỉnh vật liệu trong 3D Studio rồi lưu vào thư viện; mọi người dùng chọn nhanh ở bảng bên trái.
-- Ai cũng đọc được; chỉ admin (public.is_admin()) được thêm, đổi tên, ghi đè hoặc xóa.
begin;

create table public.studio_material_presets (
  id          uuid primary key default gen_random_uuid(),
  category    text not null check (category in ('water', 'plastic', 'glass', 'cap')),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  -- water / plastic / glass: { kind, params, densityFactor };  cap: { color, roughness, metalness, clearcoat, clearcoatRoughness }
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 4000),
  sort_order  integer not null default 0,
  created_by  uuid references auth.users(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Tên không trùng trong cùng một nhóm (không phân biệt hoa thường) → lưu cùng tên là ghi đè.
create unique index studio_material_presets_name_uidx
  on public.studio_material_presets (category, lower(btrim(name)));
create index studio_material_presets_list_idx
  on public.studio_material_presets (category, sort_order, created_at);

create trigger trg_studio_material_presets_updated
  before update on public.studio_material_presets
  for each row execute function public.set_updated_at();

alter table public.studio_material_presets enable row level security;

revoke all on public.studio_material_presets from anon, authenticated;
grant select on public.studio_material_presets to anon, authenticated;
grant insert (category, name, data, sort_order) on public.studio_material_presets to authenticated;
grant update (name, data, sort_order) on public.studio_material_presets to authenticated;
grant delete on public.studio_material_presets to authenticated;

create policy studio_material_presets_read on public.studio_material_presets
  for select to anon, authenticated
  using (true);

create policy studio_material_presets_admin_insert on public.studio_material_presets
  for insert to authenticated
  with check ((select public.is_admin()));

create policy studio_material_presets_admin_update on public.studio_material_presets
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy studio_material_presets_admin_delete on public.studio_material_presets
  for delete to authenticated
  using ((select public.is_admin()));

commit;
