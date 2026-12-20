-- Run after dashboard.sql. No customer or staff records are created here.
begin;
create table if not exists public.support_staff (
 uid uuid primary key references auth.users(id) on delete cascade,
 added_at timestamptz not null default now(),
 check(uid <> 'd7c8c6d5-6bc1-41b9-936d-979469d277b7')
);
create table if not exists public.customer_assignments (
 customer uuid primary key references auth.users(id) on delete cascade,
 agent uuid not null references public.support_staff(uid) on delete cascade,
 assigned_at timestamptz not null default now(),
 check(customer<>agent and customer<>'d7c8c6d5-6bc1-41b9-936d-979469d277b7')
);
create index if not exists customers_by_agent on public.customer_assignments(agent);
alter table public.support_staff enable row level security;
alter table public.customer_assignments enable row level security;
revoke all on public.support_staff,public.customer_assignments from public,anon,authenticated;
grant select on public.support_staff,public.customer_assignments to authenticated;
grant insert on public.support_staff to service_role;
drop policy if exists owner_staff on public.support_staff;
create policy owner_staff on public.support_staff for select to authenticated
 using(public.active_member() and auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7');
drop policy if exists owner_assignments on public.customer_assignments;
create policy owner_assignments on public.customer_assignments for select to authenticated
 using(public.active_member() and auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7');

create or replace function public.staff_change(operation text,target uuid,staff_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is distinct from 'd7c8c6d5-6bc1-41b9-936d-979469d277b7'::uuid or not public.active_member()
 then raise insufficient_privilege; end if;
 if target is null or target=auth.uid() then raise exception 'Choose a different account'; end if;
 lock table public.support_staff in share row exclusive mode;
 if operation='grant' then
   if not exists(select 1 from auth.users where id=target and email_confirmed_at is not null and (banned_until is null or banned_until<=now()))
   then raise exception 'Choose a confirmed, active account'; end if;
   delete from public.customer_assignments where customer=target;
   insert into public.support_staff(uid) values(target) on conflict do nothing;
 elsif operation='revoke' then
   delete from public.support_staff where uid=target;
 elsif operation='unassign' then
   delete from public.customer_assignments where customer=target;
 elsif operation='assign' then
   if exists(select 1 from public.support_staff where uid=target) or not exists(
     select 1 from public.support_staff s join auth.users u on s.uid=u.id
     where s.uid=staff_id and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
   then raise exception 'Choose a customer and an active staff member'; end if;
   insert into public.customer_assignments(customer,agent) values(target,staff_id)
   on conflict(customer) do update set agent=excluded.agent,assigned_at=now();
 else raise exception 'Invalid action'; end if;
end $$;

create or replace function public.is_support_staff() returns boolean
language sql stable security definer set search_path='' as $$
 select public.active_member() and exists(select 1 from public.support_staff s join auth.users u on u.id=s.uid
 where s.uid=auth.uid() and u.email_confirmed_at is not null)
$$;
create or replace function public.can_assist(customer_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.is_support_staff() and exists(select 1 from public.customer_assignments
 where customer=customer_id and agent=auth.uid())
$$;
create or replace function public.my_customers() returns table(uid uuid,email text,last_message timestamptz)
language sql stable security definer set search_path='' as $$
 select u.id,u.email::text,(select max(sent_at) from public.support_chat where member=u.id)
 from public.customer_assignments a join auth.users u on u.id=a.customer
 where a.agent=auth.uid() and public.is_support_staff() order by 3 desc nulls last,u.email
$$;
drop policy if exists assigned_read on public.support_chat;
create policy assigned_read on public.support_chat for select to authenticated using(public.can_assist(member));
drop policy if exists assigned_reply on public.support_chat;
create policy assigned_reply on public.support_chat for insert to authenticated
 with check(sender=auth.uid() and public.can_assist(member));
revoke all on function public.staff_change(text,uuid,uuid),public.my_customers(),public.is_support_staff(),public.can_assist(uuid) from public,anon;
grant execute on function public.staff_change(text,uuid,uuid),public.my_customers(),public.is_support_staff(),public.can_assist(uuid) to authenticated;
commit;
