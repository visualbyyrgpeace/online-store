-- Nuôi cá: mỗi tài khoản 1 con. Độ no giảm từ 100 về 0 trong 24 giờ, mỗi lần cho ăn +25.
begin;

create table if not exists public.user_fish (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  fullness numeric not null default 50 check (fullness between 0 and 100),
  fed_at   timestamptz not null default now()
);

-- Không cho đọc/ghi trực tiếp: chỉ đi qua 2 hàm bên dưới để không ai tự sửa độ no.
alter table public.user_fish enable row level security;
revoke all on public.user_fish from public, anon, authenticated;

create or replace function public.fish_get()
returns integer language plpgsql security definer set search_path = '' as $$
declare v integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.user_fish (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select round(greatest(0, fullness - extract(epoch from now() - fed_at) * 100 / 86400))
    into v from public.user_fish where user_id = auth.uid();
  return v;
end $$;

create or replace function public.fish_feed()
returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform public.fish_get();
  update public.user_fish
     set fullness = least(100, greatest(0, fullness - extract(epoch from now() - fed_at) * 100 / 86400) + 25),
         fed_at = now()
   where user_id = auth.uid();
  return public.fish_get();
end $$;

revoke all on function public.fish_get(), public.fish_feed() from public, anon;
grant execute on function public.fish_get(), public.fish_feed() to authenticated;

commit;
