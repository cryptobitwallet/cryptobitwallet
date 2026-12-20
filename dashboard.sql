begin;
create or replace function public.active_member() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from auth.users where id=auth.uid() and (banned_until is null or banned_until<=now()))
$$;
revoke all on function public.active_member() from public,anon;
grant execute on function public.active_member() to authenticated;
drop policy if exists active_only on public.wallet_events;
create policy active_only on public.wallet_events as restrictive for all to authenticated using(public.active_member()) with check(public.active_member());

create table if not exists public.support_chat(
 id bigint generated always as identity primary key,
 member uuid not null references auth.users(id) on delete cascade,
 sender uuid not null default auth.uid() references auth.users(id) on delete cascade,
 body text not null check(length(trim(body)) between 1 and 1000),
 sent_at timestamptz not null default now()
);
create index if not exists support_thread on public.support_chat(member,id desc);
alter table public.support_chat enable row level security;
revoke all on public.support_chat from public,anon,authenticated;
grant select,insert(member,body) on public.support_chat to authenticated;
drop policy if exists participant on public.support_chat;
create policy participant on public.support_chat for all to authenticated
 using(public.active_member() and (member=auth.uid() or auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7'))
 with check(public.active_member() and sender=auth.uid() and (member=auth.uid() or auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7'));

create or replace function public.admin_directory() returns table(uid uuid,email text,registered timestamptz,last_login timestamptz,confirmed timestamptz,suspended boolean,last_message timestamptz)
language sql stable security definer set search_path='' as $$
 select u.id,u.email::text,u.created_at,u.last_sign_in_at,u.email_confirmed_at,coalesce(u.banned_until>now(),false),
 (select max(m.sent_at) from public.support_chat m where m.member=u.id)
 from auth.users u where auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7' and public.active_member()
 order by u.created_at desc
$$;
revoke all on function public.admin_directory() from public,anon;
grant execute on function public.admin_directory() to authenticated;
commit;
