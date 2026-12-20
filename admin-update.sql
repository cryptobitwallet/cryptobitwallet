begin;
create or replace function public.admin_accounts_v2()
returns table(uid uuid,email text,registered timestamptz,last_login timestamptz,confirmed timestamptz)
language sql stable security definer set search_path='' as $$
 select u.id,u.email::text,u.created_at,u.last_sign_in_at,u.email_confirmed_at
 from auth.users u where auth.uid()='d7c8c6d5-6bc1-41b9-936d-979469d277b7'
 order by u.created_at desc
$$;
revoke all on function public.admin_accounts_v2() from public,anon;
grant execute on function public.admin_accounts_v2() to authenticated;
commit;
