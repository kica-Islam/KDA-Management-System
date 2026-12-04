-- KDA Management System — Phase 1 foundation
-- profiles, settings, courses, tracks, course_fee_history, audit_log
-- RLS on every table, default deny. Writes to money/settings go through
-- SECURITY DEFINER functions that check the caller's role and write the
-- audit log in the same transaction.

-- ---------------------------------------------------------------------------
-- Schema for helpers (not exposed through the Data API)
-- ---------------------------------------------------------------------------
create schema if not exists private;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('super_admin', 'admin');
create type public.profile_status as enum ('active', 'inactive');
create type public.fee_type as enum ('tuition', 'admission', 'transport');

-- ---------------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------------
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: admins who can log in (teachers, students, guardians never do)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  email text not null unique check (email = lower(email)),
  role public.app_role not null default 'admin',
  status public.profile_status not null default 'active',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'Login users. Admins only: role super_admin or admin.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER so policies can read profiles without recursion)
-- ---------------------------------------------------------------------------
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;

create function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'super_admin'
  );
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_super_admin() from public;
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.is_super_admin() to authenticated, service_role;

-- Never leave the school without an active Super Admin.
create function private.keep_one_super_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

create trigger profiles_keep_one_super_admin
  before update of role, status on public.profiles
  for each row execute function private.keep_one_super_admin();

-- ---------------------------------------------------------------------------
-- settings: key/value (organization, admission fee, transport, billing, backup)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key check (key ~ '^[a-z_]+$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id)
);

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- courses and tracks
-- ---------------------------------------------------------------------------
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,6}$'),
  name text not null unique check (length(trim(name)) between 1 and 80),
  description text,
  monthly_fee integer not null check (monthly_fee >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.courses.monthly_fee is
  'Latest monthly tuition set (won). Billing uses public.fee_for_month(), which reads course_fee_history, so a change only applies from its effective month.';

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function private.set_updated_at();

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 80),
  min_classes_per_week integer check (min_classes_per_week between 1 and 7),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, name)
);
create index tracks_course_id_idx on public.tracks (course_id);

create trigger tracks_set_updated_at
  before update on public.tracks
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- course_fee_history: every fee change (tuition per course, admission, transport)
-- ---------------------------------------------------------------------------
create table public.course_fee_history (
  id bigint generated always as identity primary key,
  fee_type public.fee_type not null,
  course_id uuid references public.courses (id) on delete restrict,
  old_amount integer check (old_amount >= 0),
  new_amount integer not null check (new_amount >= 0),
  effective_month date not null check (effective_month = date_trunc('month', effective_month)::date),
  reason text not null,
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now(),
  constraint course_fee_history_course_matches_type
    check ((fee_type = 'tuition') = (course_id is not null))
);
create index course_fee_history_lookup_idx
  on public.course_fee_history (fee_type, course_id, effective_month desc, changed_at desc);

-- ---------------------------------------------------------------------------
-- audit_log: insert-only record of money actions and sensitive changes
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id),
  actor_email text,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  entity_type text not null,
  entity_id text,
  amount integer,
  reason text,
  details jsonb not null default '{}'::jsonb
);
create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id);

-- Fill the actor from the session; the browser cannot claim to be someone else.
create function private.audit_log_fill()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  if (select auth.uid()) is not null then
    new.actor_id := (select auth.uid());
  end if;
  if new.actor_id is not null then
    select p.email into new.actor_email from public.profiles p where p.id = new.actor_id;
  end if;
  return new;
end;
$$;

create trigger audit_log_fill
  before insert on public.audit_log
  for each row execute function private.audit_log_fill();

create function private.audit_log_block_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is insert-only' using errcode = '42501';
end;
$$;

create trigger audit_log_no_update_delete
  before update or delete on public.audit_log
  for each row execute function private.audit_log_block_change();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function private.audit_log_block_change();

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled everywhere, default deny
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.courses enable row level security;
alter table public.tracks enable row level security;
alter table public.course_fee_history enable row level security;
alter table public.audit_log enable row level security;

-- Reads: any active admin. Writes: only through the functions below
-- (or the server, with the secret key, for creating login accounts).
create policy "Admins read profiles" on public.profiles
  for select to authenticated using ((select private.is_admin()));

create policy "Admins read settings" on public.settings
  for select to authenticated using ((select private.is_admin()));

create policy "Admins read courses" on public.courses
  for select to authenticated using ((select private.is_admin()));

create policy "Admins read tracks" on public.tracks
  for select to authenticated using ((select private.is_admin()));

create policy "Admins read fee history" on public.course_fee_history
  for select to authenticated using ((select private.is_admin()));

create policy "Admins read audit log" on public.audit_log
  for select to authenticated using ((select private.is_admin()));

create policy "Admins add audit entries" on public.audit_log
  for insert to authenticated
  with check ((select private.is_admin()) and actor_id = (select auth.uid()));

-- Nothing for anonymous visitors. The public form (Phase 2) writes through the server.
revoke all on public.profiles, public.settings, public.courses, public.tracks,
  public.course_fee_history, public.audit_log from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on functions from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Signed-in users can only read, plus insert into the audit log.
revoke insert, update, delete, truncate on public.profiles, public.settings,
  public.courses, public.tracks, public.course_fee_history from authenticated;
revoke update, delete, truncate on public.audit_log from authenticated;

-- ---------------------------------------------------------------------------
-- Fee lookup used by billing: the fee in force for a given month
-- ---------------------------------------------------------------------------
create function public.fee_for_month(p_fee_type public.fee_type, p_course_id uuid, p_month date)
returns integer
language sql
stable
set search_path = ''
as $$
  select h.new_amount
  from public.course_fee_history h
  where h.fee_type = p_fee_type
    and h.course_id is not distinct from p_course_id
    and h.effective_month <= date_trunc('month', p_month)::date
  order by h.effective_month desc, h.changed_at desc, h.id desc
  limit 1;
$$;
revoke all on function public.fee_for_month(public.fee_type, uuid, date) from public, anon;
grant execute on function public.fee_for_month(public.fee_type, uuid, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- change_fee: Super Admin only. Applies from next month (Asia/Seoul).
-- Updates the amount, writes fee history and the audit log in one transaction.
-- ---------------------------------------------------------------------------
create function public.change_fee(
  p_fee_type public.fee_type,
  p_course_id uuid,
  p_new_amount integer,
  p_reason text
)
returns public.course_fee_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old integer;
  v_effective date;
  v_course_code text;
  v_entity_id text;
  v_row public.course_fee_history;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change fees.' using errcode = '42501';
  end if;
  if p_new_amount is null or p_new_amount < 0 or p_new_amount > 10000000 then
    raise exception 'The fee must be a whole number of won between 0 and 10,000,000.' using errcode = '22023';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;

  v_effective := (date_trunc('month', now() at time zone 'Asia/Seoul') + interval '1 month')::date;

  if p_fee_type = 'tuition' then
    if p_course_id is null then
      raise exception 'Choose a course.' using errcode = '22023';
    end if;
    select c.monthly_fee, c.code into v_old, v_course_code
      from public.courses c where c.id = p_course_id for update;
    if not found then
      raise exception 'Course not found.' using errcode = 'P0002';
    end if;
    if v_old = p_new_amount then
      raise exception 'The new fee is the same as the current fee.' using errcode = '22023';
    end if;
    update public.courses set monthly_fee = p_new_amount where id = p_course_id;
    v_entity_id := p_course_id::text;
  elsif p_fee_type = 'admission' then
    if p_course_id is not null then
      raise exception 'The admission fee is not tied to a course.' using errcode = '22023';
    end if;
    select (s.value ->> 'amount')::integer into v_old
      from public.settings s where s.key = 'admission_fee' for update;
    if v_old = p_new_amount then
      raise exception 'The new fee is the same as the current fee.' using errcode = '22023';
    end if;
    update public.settings
      set value = jsonb_set(value, '{amount}', to_jsonb(p_new_amount)), updated_by = (select auth.uid())
      where key = 'admission_fee';
    v_entity_id := 'admission_fee';
  else
    if p_course_id is not null then
      raise exception 'The transport fee is not tied to a course.' using errcode = '22023';
    end if;
    select (s.value ->> 'monthly_fee')::integer into v_old
      from public.settings s where s.key = 'transport' for update;
    if v_old = p_new_amount then
      raise exception 'The new fee is the same as the current fee.' using errcode = '22023';
    end if;
    update public.settings
      set value = jsonb_set(value, '{monthly_fee}', to_jsonb(p_new_amount)), updated_by = (select auth.uid())
      where key = 'transport';
    v_entity_id := 'transport';
  end if;

  insert into public.course_fee_history
    (fee_type, course_id, old_amount, new_amount, effective_month, reason, changed_by)
  values
    (p_fee_type, p_course_id, v_old, p_new_amount, v_effective, trim(p_reason), (select auth.uid()))
  returning * into v_row;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, amount, reason, details)
  values (
    (select auth.uid()),
    'fee.change',
    case when p_fee_type = 'tuition' then 'course' else 'setting' end,
    v_entity_id,
    p_new_amount,
    trim(p_reason),
    jsonb_build_object(
      'fee_type', p_fee_type,
      'course_code', v_course_code,
      'old_amount', v_old,
      'new_amount', p_new_amount,
      'effective_month', v_effective
    )
  );

  return v_row;
end;
$$;
revoke all on function public.change_fee(public.fee_type, uuid, integer, text) from public, anon;
grant execute on function public.change_fee(public.fee_type, uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- update_organization: Super Admin only; audited with the changed fields.
-- ---------------------------------------------------------------------------
create function public.update_organization(p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_changed jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change the organization details.' using errcode = '42501';
  end if;
  if p_value is null or jsonb_typeof(p_value) <> 'object' then
    raise exception 'Invalid organization details.' using errcode = '22023';
  end if;

  select s.value into v_old from public.settings s where s.key = 'organization' for update;

  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v_old -> k, 'to', p_value -> k)), '{}'::jsonb)
    into v_changed
    from (
      select k from jsonb_object_keys(p_value) as k
      union
      select k from jsonb_object_keys(coalesce(v_old, '{}'::jsonb)) as k
    ) keys
    where (v_old -> k) is distinct from (p_value -> k);

  if v_changed = '{}'::jsonb then
    return p_value;
  end if;

  update public.settings
    set value = p_value, updated_by = (select auth.uid())
    where key = 'organization';

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'settings.organization_update', 'setting', 'organization',
          jsonb_build_object('changes', v_changed));

  return p_value;
end;
$$;
revoke all on function public.update_organization(jsonb) from public, anon;
grant execute on function public.update_organization(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- set_admin_role / set_admin_status: Super Admin only; audited.
-- (The server also bans or unbans the login account when status changes.)
-- ---------------------------------------------------------------------------
create function public.set_admin_role(p_profile_id uuid, p_role public.app_role)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.app_role;
  v_row public.profiles;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change roles.' using errcode = '42501';
  end if;
  select p.role into v_old from public.profiles p where p.id = p_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if v_old = p_role then
    select * into v_row from public.profiles where id = p_profile_id;
    return v_row;
  end if;

  update public.profiles set role = p_role where id = p_profile_id returning * into v_row;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), 'user.role_change', 'profile', p_profile_id::text,
          jsonb_build_object('email', v_row.email, 'from', v_old, 'to', p_role));
  return v_row;
end;
$$;
revoke all on function public.set_admin_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_admin_role(uuid, public.app_role) to authenticated;

create function public.set_admin_status(p_profile_id uuid, p_status public.profile_status)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profile_status;
  v_row public.profiles;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change who has access.' using errcode = '42501';
  end if;
  if p_profile_id = (select auth.uid()) and p_status = 'inactive' then
    raise exception 'You cannot deactivate your own account.' using errcode = '22023';
  end if;
  select p.status into v_old from public.profiles p where p.id = p_profile_id for update;
  if not found then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;
  if v_old = p_status then
    select * into v_row from public.profiles where id = p_profile_id;
    return v_row;
  end if;

  update public.profiles set status = p_status where id = p_profile_id returning * into v_row;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values ((select auth.uid()), case when p_status = 'inactive' then 'user.deactivate' else 'user.reactivate' end,
          'profile', p_profile_id::text, jsonb_build_object('email', v_row.email));
  return v_row;
end;
$$;
revoke all on function public.set_admin_status(uuid, public.profile_status) from public, anon;
grant execute on function public.set_admin_status(uuid, public.profile_status) to authenticated;

-- ---------------------------------------------------------------------------
-- Seed data (spec sections 1 and 2)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values
  ('organization', jsonb_build_object(
    'name', 'Darul-Arqam Islamic School & Culture Center',
    'name_arabic', 'دار الأرقم',
    'parent_organization', 'A Project of KICA — Korea Islamic Culture Association',
    'parent_organization_korean', '사단법인 한국 이슬람 문화 협회',
    'phone', '031-878-2015',
    'website', 'www.kicaislam.com',
    'email', '',
    'whatsapp', '',
    'facebook', '',
    'address', '경기도 양주시 광적면 가래비길 18 2층',
    'address_english', 'Garaebi-gil 18, 2nd floor, Gwangjeok-myeon, Yangju-si, Gyeonggi-do, South Korea',
    'receipt_footer', ''
  )),
  ('admission_fee', jsonb_build_object('amount', 50000, 'includes', jsonb_build_array('Books', 'School bag'))),
  ('transport', jsonb_build_object('monthly_fee', 0, 'free_conditions', jsonb_build_array())),
  ('billing', jsonb_build_object(
    'currency', 'KRW',
    'payment_methods', jsonb_build_array('Cash', 'Bank deposit', 'Bank transfer')
  )),
  ('backup', jsonb_build_object('last_run_at', null, 'status', null, 'tables', null, 'message', null));

with c as (
  insert into public.courses (code, name, description, monthly_fee, sort_order) values
    ('QUR', 'Qur''an', 'Qur''an reading and memorisation.', 100000, 1),
    ('ISL', 'Islamic Studies', 'Fiqh and faith.', 100000, 2),
    ('LNG', 'Language', 'Bengali, Urdu, Korean and English.', 100000, 3),
    ('CHR', 'Character', 'Islamic upbringing.', 100000, 4)
  returning id, code
)
insert into public.tracks (course_id, name, min_classes_per_week, sort_order)
select c.id, t.name, t.min_classes, t.sort_order
from c
join (values
  ('QUR', 'Tajweed', null::integer, 1),
  ('QUR', 'Hifz', 3, 2),
  ('ISL', 'Fiqh', null, 1),
  ('ISL', 'Faith', null, 2),
  ('LNG', 'Bengali', null, 1),
  ('LNG', 'Urdu', null, 2),
  ('LNG', 'Korean', null, 3),
  ('LNG', 'English', null, 4),
  ('CHR', 'Islamic Upbringing', null, 1)
) as t(code, name, min_classes, sort_order) on t.code = c.code;

insert into public.course_fee_history (fee_type, course_id, old_amount, new_amount, effective_month, reason)
select 'tuition', id, null, monthly_fee, date '2026-12-01', 'Initial fee (spec v1.3)'
from public.courses;

insert into public.course_fee_history (fee_type, course_id, old_amount, new_amount, effective_month, reason) values
  ('admission', null, null, 50000, date '2026-12-01', 'Initial fee (spec v1.3)'),
  ('transport', null, null, 0, date '2026-12-01', 'Initial fee: not set yet');
