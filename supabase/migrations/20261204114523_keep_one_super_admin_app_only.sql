-- The "keep one active Super Admin" guard protects admins from locking the
-- school out through the app. Server maintenance with the secret key (no
-- signed-in user, e.g. cleaning up QA accounts before the first real Super
-- Admin is seeded) may still deactivate the last one.

create or replace function private.keep_one_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if old.role = 'super_admin' and old.status = 'active'
     and (new.role <> 'super_admin' or new.status <> 'active')
     and not exists (
       select 1 from public.profiles p
       where p.id <> old.id and p.role = 'super_admin' and p.status = 'active'
     )
  then
    raise exception 'At least one active Super Admin is required.'
      using errcode = 'P0001', hint = 'last_super_admin';
  end if;
  return new;
end;
$$;
