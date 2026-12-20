begin;
create table public.wallet_events (
 id bigint generated always as identity primary key,
 owner_id uuid not null default auth.uid() references auth.users on delete cascade,
 created_at timestamptz not null default now(),
 kind text not null check(kind in ('Connection','Lookup','Payment','Support')),
 detail text not null check(length(detail) between 1 and 500),
 network text not null check(network in ('Ethereum','Sepolia','None'))
);
alter table public.wallet_events enable row level security;
revoke all on public.wallet_events from anon,authenticated,public;
grant select,insert(kind,detail,network) on public.wallet_events to authenticated;
create policy own_insert on public.wallet_events for insert to authenticated with check(owner_id=auth.uid());
create policy own_read on public.wallet_events for select to authenticated using(owner_id=auth.uid() or auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7');
create function public.admin_accounts() returns table(uid uuid,email text,registered timestamptz,last_login timestamptz)
language sql stable security definer set search_path='' as $$
 select id,email::text,created_at,last_sign_in_at from auth.users
 where auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7' order by created_at desc
$$;
revoke all on function public.admin_accounts() from public,anon;
grant execute on function public.admin_accounts() to authenticated;
commit;
