-- KDA Management System — Phase 2: enrollment and students
-- families, students, enrollments, student_notes, coupons, coupon_redemptions,
-- submission_guard, notifications, notification_reads.
--
-- RLS on every table. The app writes only through the SECURITY DEFINER
-- functions below, which check the caller's role and write the audit log in
-- the same transaction. Admins may also write students directly (spec 5.5:
-- delete stays Super Admin only); such direct writes are audited by trigger.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.student_status as enum
  ('pending', 'pending_review', 'contacted', 'enrolled', 'left', 'cancelled');
create type public.created_via as enum ('website', 'admin', 'import');
create type public.gender as enum ('male', 'female');
create type public.quran_level as enum ('beginner', 'intermediate', 'advanced');
create type public.teacher_pref as enum ('male', 'female', 'none');
create type public.weekday as enum ('sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri');
create type public.discount_fund as enum ('zakat', 'special', 'not_set');
create type public.coupon_kind as enum ('percent', 'fixed');
create type public.referral_source as enum
  ('facebook', 'whatsapp', 'youtube', 'website', 'friend_family', 'email', 'other');
create type public.notification_kind as enum
  ('new_enrollment', 'needs_review', 'reenrollment', 'second_course', 'import_done');

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
create function private.current_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', now() at time zone 'Asia/Seoul')::date;
$$;

create function private.seoul_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Seoul')::date;
$$;

create function private.jtext(p jsonb, k text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(p ->> k), '');
$$;

create function private.name_key(p_first text, p_last text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(coalesce(p_first, '') || coalesce(p_last, ''), '[^[:alnum:]]', '', 'g'));
$$;

-- Marks the transaction as running inside an audited function, so the
-- direct-write audit trigger does not log the same change twice.
create function private.mark_rpc()
returns void
language sql
volatile
set search_path = ''
as $$
  select set_config('app.in_rpc', 'on', true);
$$;

create function private.audit(
  p_action text,
  p_student_id uuid,
  p_details jsonb default '{}'::jsonb,
  p_amount integer default null,
  p_reason text default null,
  p_entity_type text default 'student',
  p_entity_id text default null
)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, entity_type, entity_id, amount, reason, details)
  values ((select auth.uid()), p_action, p_entity_type, coalesce(p_entity_id, p_student_id::text),
          p_amount, nullif(btrim(p_reason), ''), coalesce(p_details, '{}'::jsonb));
$$;

create function private.require_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'You need an active admin account for this.' using errcode = '42501';
  end if;
end;
$$;

grant execute on function private.current_month(), private.seoul_today(),
  private.jtext(jsonb, text), private.name_key(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- families (grouping UI arrives with billing in Phase 3)
-- ---------------------------------------------------------------------------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  email text check (email = lower(email)),
  phone text check (length(phone) <= 30),
  note text check (length(note) <= 2000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger families_set_updated_at
  before update on public.families
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- students
-- ---------------------------------------------------------------------------
create sequence public.student_no_seq start 1001;

create table public.students (
  id uuid primary key default gen_random_uuid(),
  student_no integer not null unique default nextval('public.student_no_seq'),
  first_name text not null check (length(btrim(first_name)) between 1 and 60),
  last_name text not null check (length(btrim(last_name)) between 1 and 60),
  name_key text generated always as (private.name_key(first_name, last_name)) stored,
  date_of_birth date check (date_of_birth > date '1900-01-01'),
  gender public.gender,
  country_of_origin text check (length(country_of_origin) <= 80),
  languages text[] not null default '{}',
  quran_level public.quran_level,
  memorized text check (length(memorized) <= 500),
  guardian_name text check (length(guardian_name) <= 120),
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  phone text not null check (length(phone) between 4 and 30),
  address text check (length(address) <= 300),
  needs_transport boolean not null default false,
  referral public.referral_source,
  referral_other text check (length(referral_other) <= 120),
  existing_student boolean not null default false,
  status public.student_status not null default 'pending',
  review_reason text check (length(review_reason) <= 200),
  created_via public.created_via not null,
  admission_fee_due boolean not null default true,
  books_given_on date,
  bag_given_on date,
  uses_transport boolean not null default false,
  pickup_note text check (length(pickup_note) <= 300),
  free_transport boolean not null default false,
  free_transport_condition text check (length(free_transport_condition) <= 80),
  free_transport_note text check (length(free_transport_note) <= 300),
  free_transport_by uuid references public.profiles (id),
  free_transport_at timestamptz,
  left_on date,
  archived_at timestamptz,
  archived_by uuid references public.profiles (id),
  registered_at timestamptz not null default now(),
  reenrolled_at timestamptz,
  family_id uuid references public.families (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_free_transport_condition
    check (not free_transport or (uses_transport and free_transport_condition is not null)),
  constraint students_left_has_date check ((status = 'left') = (left_on is not null))
);
comment on column public.students.name_key is
  'First + last name, lower case, spaces and punctuation removed. With email, identifies a returning student (spec 5.4).';
create index students_match_idx on public.students (name_key, email);
create index students_status_idx on public.students (status) where archived_at is null;
create index students_family_idx on public.students (family_id);

create trigger students_set_updated_at
  before update on public.students
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- enrollments: student x course x track. One per enrollment form.
-- start_month null = not started yet; end_month null = open.
-- ---------------------------------------------------------------------------
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  course_id uuid references public.courses (id) on delete restrict,
  track_id uuid references public.tracks (id) on delete restrict,
  classes_per_week integer not null check (classes_per_week between 1 and 7),
  preferred_days public.weekday[] not null default '{}',
  time_from time,
  time_to time,
  teacher_pref public.teacher_pref not null default 'none',
  start_month date check (start_month = date_trunc('month', start_month)::date),
  end_month date check (end_month = date_trunc('month', end_month)::date),
  agreed_fee integer check (agreed_fee between 0 and 10000000),
  agreed_fee_fund public.discount_fund not null default 'not_set',
  created_via public.created_via not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrollments_time_order check (time_from is null or time_to is null or time_to > time_from),
  constraint enrollments_month_order check (start_month is null or end_month is null or end_month >= start_month),
  constraint enrollments_track_needs_course check (track_id is null or course_id is not null)
);
comment on column public.enrollments.agreed_fee is
  'Monthly amount agreed with the family instead of the standard fee (won). Null = standard fee.';
create index enrollments_student_idx on public.enrollments (student_id);
create index enrollments_course_idx on public.enrollments (course_id);

create trigger enrollments_set_updated_at
  before update on public.enrollments
  for each row execute function private.set_updated_at();

create function private.enrollment_track_matches()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.track_id is not null and not exists (
    select 1 from public.tracks t where t.id = new.track_id and t.course_id = new.course_id
  ) then
    raise exception 'The track does not belong to the chosen course.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger enrollments_track_matches
  before insert or update of course_id, track_id on public.enrollments
  for each row execute function private.enrollment_track_matches();

-- ---------------------------------------------------------------------------
-- student_notes: free-text admin notes (Notes & History tab)
-- ---------------------------------------------------------------------------
create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  author_id uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index student_notes_student_idx on public.student_notes (student_id, created_at desc);

-- ---------------------------------------------------------------------------
-- coupons and redemptions (spec 9.1)
-- ---------------------------------------------------------------------------
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,6}-[0-9]{6}-[A-Z0-9]{4}-F?[0-9]+$'),
  occasion text not null check (length(btrim(occasion)) between 1 and 120),
  course_id uuid references public.courses (id) on delete restrict,
  kind public.coupon_kind not null,
  value integer not null,
  fund public.discount_fund not null check (fund in ('zakat', 'special')),
  expires_on date,
  usage_limit integer not null default 1 check (usage_limit between 1 and 10000),
  is_active boolean not null default true,
  description text check (length(description) <= 500),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_value_range check (
    (kind = 'percent' and value between 1 and 100) or (kind = 'fixed' and value between 1 and 10000000)
  )
);
comment on column public.coupons.course_id is 'Null = all courses.';
create trigger coupons_set_updated_at
  before update on public.coupons
  for each row execute function private.set_updated_at();

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete restrict,
  enrollment_id uuid not null references public.enrollments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  discount_amount integer not null check (discount_amount >= 0),
  zakat_declared boolean not null default false,
  source text not null check (source in ('form', 'admin', 'import')),
  redeemed_at timestamptz not null default now(),
  redeemed_by uuid references public.profiles (id),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id)
);
comment on column public.coupon_redemptions.discount_amount is
  'Monthly discount at the time the coupon was applied (snapshot, won).';
create unique index coupon_redemptions_one_active_idx
  on public.coupon_redemptions (enrollment_id) where removed_at is null;
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id) where removed_at is null;

-- ---------------------------------------------------------------------------
-- submission_guard: double-submit ids and rate-limit counters for the public
-- form. Hashes only (HMAC of IP / email / submit id), never raw values.
-- Reached only by the server with the secret key.
-- ---------------------------------------------------------------------------
create table public.submission_guard (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('submit', 'rate_ip', 'rate_email', 'coupon_ip')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  response jsonb,
  created_at timestamptz not null default now()
);
create unique index submission_guard_submit_idx on public.submission_guard (key_hash) where kind = 'submit';
create index submission_guard_lookup_idx on public.submission_guard (kind, key_hash, created_at desc);
create index submission_guard_created_idx on public.submission_guard (created_at);

-- ---------------------------------------------------------------------------
-- notifications (in-app) and per-admin read state
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind public.notification_kind not null,
  title text not null check (length(title) between 1 and 300),
  body text check (length(body) <= 2000),
  student_id uuid references public.students (id) on delete set null,
  enrollment_id uuid references public.enrollments (id) on delete set null,
  data jsonb not null default '{}'::jsonb,
  action_state text check (action_state in ('open', 'closed_previous', 'kept_both', 'void')),
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_created_idx on public.notifications (created_at desc);
create index notifications_open_idx on public.notifications (created_at desc) where action_state = 'open';

create table public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, profile_id)
);
create index notification_reads_profile_idx on public.notification_reads (profile_id);

create function private.notify(
  p_kind public.notification_kind,
  p_title text,
  p_body text,
  p_student_id uuid,
  p_enrollment_id uuid,
  p_data jsonb default '{}'::jsonb,
  p_action_state text default null
)
returns uuid
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.notifications (kind, title, body, student_id, enrollment_id, data, action_state)
  values (p_kind, left(p_title, 300), left(p_body, 2000), p_student_id, p_enrollment_id,
          coalesce(p_data, '{}'::jsonb), p_action_state)
  returning id;
$$;

-- ---------------------------------------------------------------------------
-- Billing hook: was this student ever billed? (Phase 3 replaces this with a
-- check of monthly_bills and the discount ledger.)
-- ---------------------------------------------------------------------------
create function private.student_was_billed(p_student_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select false;
$$;

create function private.block_billed_student_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.student_was_billed(old.id) then
    raise exception 'This student was billed. Archive the record instead; billed records are never deleted.'
      using errcode = '42501';
  end if;
  return old;
end;
$$;
create trigger students_block_billed_delete
  before delete on public.students
  for each row execute function private.block_billed_student_delete();

-- ---------------------------------------------------------------------------
-- Audit of direct writes (outside the functions below)
-- ---------------------------------------------------------------------------
create function private.audit_direct_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_details jsonb;
begin
  if coalesce(current_setting('app.in_rpc', true), '') = 'on' then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, jsonb_build_object('from', v_old -> k, 'to', v_new -> k)), '{}'::jsonb)
      into v_details
      from jsonb_object_keys(v_new) as k
      where k not in ('updated_at', 'name_key') and (v_old -> k) is distinct from (v_new -> k);
    if v_details = '{}'::jsonb then
      return null;
    end if;
    v_details := jsonb_build_object('changes', v_details);
  else
    v_details := jsonb_build_object('row', v_row);
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, details)
  values (
    (select auth.uid()),
    tg_table_name || '.direct_' || lower(tg_op),
    'student',
    case when tg_table_name = 'students' then v_row ->> 'id' else v_row ->> 'student_id' end,
    v_details || jsonb_build_object('table', tg_table_name, 'row_id', v_row ->> 'id')
  );
  return null;
end;
$$;

create trigger students_audit_direct
  after insert or update or delete on public.students
  for each row execute function private.audit_direct_write();
create trigger enrollments_audit_direct
  after insert or update or delete on public.enrollments
  for each row execute function private.audit_direct_write();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.families enable row level security;
alter table public.students enable row level security;
alter table public.enrollments enable row level security;
alter table public.student_notes enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.submission_guard enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_reads enable row level security;

create policy "Admins read families" on public.families
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add families" on public.families
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins update families" on public.families
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Super Admins delete families" on public.families
  for delete to authenticated using ((select private.is_super_admin()));

create policy "Admins read students" on public.students
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add students" on public.students
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins update students" on public.students
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Super Admins delete students" on public.students
  for delete to authenticated using ((select private.is_super_admin()));

create policy "Admins read enrollments" on public.enrollments
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add enrollments" on public.enrollments
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins update enrollments" on public.enrollments
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Admins read student notes" on public.student_notes
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add student notes" on public.student_notes
  for insert to authenticated
  with check ((select private.is_admin()) and author_id = (select auth.uid()));

create policy "Admins read coupons" on public.coupons
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read coupon redemptions" on public.coupon_redemptions
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read notifications" on public.notifications
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read their own read marks" on public.notification_reads
  for select to authenticated using ((select private.is_admin()) and profile_id = (select auth.uid()));
-- submission_guard: no policies. Only the server (secret key) reaches it.

revoke all on public.families, public.students, public.enrollments, public.student_notes,
  public.coupons, public.coupon_redemptions, public.submission_guard, public.notifications,
  public.notification_reads from anon;
revoke all on sequence public.student_no_seq from anon;

revoke all on public.submission_guard from authenticated;
revoke insert, update, delete, truncate on public.coupons, public.coupon_redemptions,
  public.notifications, public.notification_reads from authenticated;
revoke delete, truncate on public.enrollments, public.student_notes from authenticated;
revoke update on public.student_notes from authenticated;
revoke truncate on public.students, public.families from authenticated;

-- ---------------------------------------------------------------------------
-- Fees: one source for the form preview, the submission, the lists and
-- (Phase 3) billing. Amounts are whole won.
-- ---------------------------------------------------------------------------
create function private.coupon_discount(p_kind public.coupon_kind, p_value integer, p_fee integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_fee is null or p_fee <= 0 then 0
    when p_kind = 'percent' then least(p_fee, round(p_fee * p_value / 100.0)::integer)
    else least(p_fee, p_value)
  end;
$$;

create function private.coupon_uses(p_coupon_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.coupon_redemptions r
  where r.coupon_id = p_coupon_id and r.removed_at is null;
$$;

-- Why a coupon cannot be used for a course, or null when it can.
create function private.coupon_problem(p_coupon public.coupons, p_course_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_coupon.id is null then 'not_found'
    when not p_coupon.is_active then 'inactive'
    when p_coupon.expires_on is not null and p_coupon.expires_on < private.seoul_today() then 'expired'
    when private.coupon_uses(p_coupon.id) >= p_coupon.usage_limit then 'used_up'
    when p_coupon.course_id is not null and p_coupon.course_id is distinct from p_course_id then 'wrong_course'
    else null
  end;
$$;

create function private.coupon_message(p_problem text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_problem
    when 'not_found' then 'This coupon code was not found. Check the code and try again.'
    when 'inactive' then 'This coupon is no longer active.'
    when 'expired' then 'This coupon has expired.'
    when 'used_up' then 'This coupon has already been used.'
    when 'wrong_course' then 'This coupon is not valid for the chosen course.'
    else 'This coupon cannot be used.'
  end;
$$;

create function private.normalize_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g')), '');
$$;

-- Tuition quote for the public form and Add Student. Display and submission
-- both use this; nothing typed in the browser is ever taken as an amount.
create function public.quote_enrollment(p_course_id uuid, p_coupon_code text, p_existing_student boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_month date := private.current_month();
  v_fee integer;
  v_admission integer;
  v_code text := private.normalize_code(p_coupon_code);
  v_coupon public.coupons;
  v_problem text;
  v_discount integer := 0;
begin
  if (select auth.role()) <> 'service_role' and not private.is_admin() then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.courses c where c.id = p_course_id and c.is_active) then
    raise exception 'Choose a course.' using errcode = '22023';
  end if;

  v_fee := coalesce(public.fee_for_month('tuition', p_course_id, v_month), 0);
  v_admission := case when coalesce(p_existing_student, false) then 0
                      else coalesce(public.fee_for_month('admission', null, v_month), 0) end;

  if v_code is not null then
    select * into v_coupon from public.coupons c where c.code = v_code;
    v_problem := private.coupon_problem(v_coupon, p_course_id);
    if v_problem is null then
      v_discount := private.coupon_discount(v_coupon.kind, v_coupon.value, v_fee);
    end if;
  end if;

  return jsonb_build_object(
    'course_id', p_course_id,
    'month', v_month,
    'standard_fee', v_fee,
    'discount', v_discount,
    'monthly_fee', v_fee - v_discount,
    'admission_fee', v_admission,
    'first_payment', v_admission + v_fee - v_discount,
    'coupon', case when v_code is not null and v_problem is null then jsonb_build_object(
      'code', v_coupon.code, 'kind', v_coupon.kind, 'value', v_coupon.value,
      'fund', v_coupon.fund, 'occasion', v_coupon.occasion) end,
    'coupon_error', v_problem,
    'coupon_message', case when v_problem is not null then private.coupon_message(v_problem) end
  );
end;
$$;
revoke all on function public.quote_enrollment(uuid, text, boolean) from public, anon;
grant execute on function public.quote_enrollment(uuid, text, boolean) to authenticated, service_role;

-- Current monthly fee of one enrollment: standard fee, then either an agreed
-- fee or a coupon (never both).
create function public.enrollment_fee(p_enrollment_id uuid)
returns table (standard_fee integer, discount integer, net integer, source text, fund public.discount_fund, coupon_code text)
language sql
stable
set search_path = ''
as $$
  with e as (
    select en.*, coalesce(public.fee_for_month('tuition', en.course_id, private.current_month()), 0) as fee
    from public.enrollments en where en.id = p_enrollment_id
  ),
  cp as (
    select c.kind, c.value, c.fund, c.code
    from public.coupon_redemptions r join public.coupons c on c.id = r.coupon_id
    where r.enrollment_id = p_enrollment_id and r.removed_at is null
    limit 1
  )
  select
    case when e.course_id is null then 0 else e.fee end,
    case
      when e.course_id is null then 0
      when e.agreed_fee is not null then greatest(e.fee - e.agreed_fee, 0)
      when cp.kind is not null then private.coupon_discount(cp.kind, cp.value, e.fee)
      else 0
    end,
    case
      when e.course_id is null then 0
      when e.agreed_fee is not null then e.agreed_fee
      when cp.kind is not null then e.fee - private.coupon_discount(cp.kind, cp.value, e.fee)
      else e.fee
    end,
    case when e.course_id is null then null
         when e.agreed_fee is not null then 'agreed_fee'
         when cp.kind is not null then 'coupon' end,
    case when e.course_id is null then null
         when e.agreed_fee is not null then e.agreed_fee_fund
         when cp.kind is not null then cp.fund end,
    cp.code
  from e left join cp on true;
$$;
revoke all on function public.enrollment_fee(uuid) from public, anon;
grant execute on function public.enrollment_fee(uuid) to authenticated, service_role;

-- An enrollment is open when it has not been cancelled (never started and
-- closed) and has not ended before the current month.
create function private.enrollment_is_open(p_start date, p_end date)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not (p_start is null and p_end is not null)
     and (p_end is null or p_end >= private.current_month());
$$;
grant execute on function private.enrollment_is_open(date, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Lists (security_invoker: RLS of the caller applies)
-- ---------------------------------------------------------------------------
create view public.student_list
with (security_invoker = true)
as
select
  s.id,
  s.student_no,
  s.first_name,
  s.last_name,
  s.first_name || ' ' || s.last_name as full_name,
  s.guardian_name,
  s.email,
  s.phone,
  s.date_of_birth,
  s.gender,
  s.status,
  s.review_reason,
  s.archived_at,
  s.existing_student,
  s.created_via,
  s.referral,
  s.referral_other,
  s.registered_at,
  s.reenrolled_at,
  s.uses_transport,
  s.free_transport,
  coalesce(e.course_ids, '{}') as course_ids,
  coalesce(e.track_ids, '{}') as track_ids,
  e.courses_label,
  coalesce(e.classes_per_week, 0) as classes_per_week,
  coalesce(e.monthly_fee, 0) as monthly_fee,
  coalesce(e.has_unstarted, false) as has_unstarted,
  coalesce(e.needs_course, false) as needs_course,
  lower(concat_ws(' ', s.first_name, s.last_name, s.first_name || s.last_name, s.guardian_name, s.email,
    regexp_replace(s.phone, '\D', '', 'g'), s.student_no::text)) as search_text
from public.students s
left join lateral (
  select
    array_agg(en.course_id) filter (where en.course_id is not null) as course_ids,
    array_agg(en.track_id) filter (where en.track_id is not null) as track_ids,
    string_agg(coalesce(c.name, 'Needs course') || coalesce(' · ' || t.name, ''), ', '
               order by c.sort_order nulls last, t.sort_order) as courses_label,
    sum(en.classes_per_week)::integer as classes_per_week,
    sum((select f.net from public.enrollment_fee(en.id) f))::integer as monthly_fee,
    bool_or(en.start_month is null) as has_unstarted,
    bool_or(en.course_id is null) as needs_course
  from public.enrollments en
  left join public.courses c on c.id = en.course_id
  left join public.tracks t on t.id = en.track_id
  where en.student_id = s.id and private.enrollment_is_open(en.start_month, en.end_month)
) e on true;

create view public.coupon_list
with (security_invoker = true)
as
select
  c.id,
  c.code,
  c.occasion,
  c.course_id,
  co.code as course_code,
  coalesce(co.name, 'All courses') as course_name,
  c.kind,
  c.value,
  c.fund,
  c.expires_on,
  c.usage_limit,
  c.is_active,
  c.description,
  c.created_at,
  coalesce(u.uses, 0) as uses,
  coalesce(u.monthly_discount, 0) as monthly_discount,
  case
    when not c.is_active then 'inactive'
    when c.expires_on is not null and c.expires_on < private.seoul_today() then 'expired'
    when coalesce(u.uses, 0) >= c.usage_limit then 'used_up'
    else 'active'
  end as status,
  lower(c.code || ' ' || c.occasion) as search_text
from public.coupons c
left join public.courses co on co.id = c.course_id
left join lateral (
  select count(*)::integer as uses, sum(r.discount_amount)::integer as monthly_discount
  from public.coupon_redemptions r
  where r.coupon_id = c.id and r.removed_at is null
) u on true;

revoke all on public.student_list, public.coupon_list from anon;
grant select on public.student_list, public.coupon_list to authenticated;

-- ---------------------------------------------------------------------------
-- Validation shared by the form, Add Student, import and profile actions.
-- (The server validates every field first with friendlier messages; these
-- checks are the last line.)
-- ---------------------------------------------------------------------------
create function private.check_student(p jsonb, p_strict boolean)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_dob date := (private.jtext(p, 'date_of_birth'))::date;
  v_age integer;
begin
  if private.jtext(p, 'first_name') is null or private.jtext(p, 'last_name') is null then
    raise exception 'First and last name are required.' using errcode = '22023';
  end if;
  if private.jtext(p, 'email') is null or private.jtext(p, 'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required.' using errcode = '22023';
  end if;
  if private.jtext(p, 'phone') is null then
    raise exception 'A phone / WhatsApp number is required.' using errcode = '22023';
  end if;
  if v_dob is not null then
    v_age := extract(year from age(private.seoul_today(), v_dob))::integer;
    if v_age < 4 or v_age > 100 then
      raise exception 'The student must be between 4 and 100 years old.' using errcode = '22023';
    end if;
  end if;
  if p_strict then
    if v_dob is null or private.jtext(p, 'gender') is null or private.jtext(p, 'country_of_origin') is null
       or private.jtext(p, 'quran_level') is null or private.jtext(p, 'referral') is null
       or jsonb_array_length(coalesce(p -> 'languages', '[]'::jsonb)) = 0 then
      raise exception 'Please complete every required field.' using errcode = '22023';
    end if;
    if v_age < 18 and private.jtext(p, 'guardian_name') is null then
      raise exception 'A parent or guardian name is required for a student under 18.' using errcode = '22023';
    end if;
    if coalesce((p ->> 'needs_transport')::boolean, false) and private.jtext(p, 'address') is null then
      raise exception 'An address is required when the student needs school transport.' using errcode = '22023';
    end if;
    if private.jtext(p, 'referral') = 'other' and private.jtext(p, 'referral_other') is null then
      raise exception 'Tell us how you heard about us.' using errcode = '22023';
    end if;
  end if;
end;
$$;

create function private.days_from(p jsonb)
returns public.weekday[]
language sql
immutable
set search_path = ''
as $$
  -- Distinct days in week order (Sat → Fri, the enum order).
  select coalesce(array(
    select x.d from (
      select distinct d::public.weekday as d from jsonb_array_elements_text(coalesce(p -> 'preferred_days', '[]'::jsonb)) as d
    ) as x order by x.d
  ), '{}');
$$;

create function private.check_enrollment(
  p_course_id uuid,
  p_track_id uuid,
  p_classes integer,
  p_days public.weekday[],
  p_time_from time,
  p_time_to time,
  p_require_days boolean
)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_min integer;
begin
  if p_course_id is not null and not exists (select 1 from public.courses c where c.id = p_course_id and c.is_active) then
    raise exception 'Choose an active course.' using errcode = '22023';
  end if;
  if p_course_id is not null and p_track_id is null
     and exists (select 1 from public.tracks t where t.course_id = p_course_id and t.is_active) then
    raise exception 'Choose a track for the course.' using errcode = '22023';
  end if;
  if p_track_id is not null then
    select t.min_classes_per_week into v_min from public.tracks t
      where t.id = p_track_id and t.course_id = p_course_id and t.is_active;
    if not found then
      raise exception 'Choose a track that belongs to the course.' using errcode = '22023';
    end if;
  end if;
  if p_classes is null or p_classes not between 1 and 7 then
    raise exception 'Classes per week must be between 1 and 7.' using errcode = '22023';
  end if;
  if v_min is not null and p_classes < v_min then
    raise exception 'This track needs at least % classes a week.', v_min using errcode = '22023';
  end if;
  if (p_require_days or cardinality(p_days) > 0) and cardinality(p_days) <> p_classes then
    raise exception 'Choose exactly % preferred day(s), one for each class a week.', p_classes using errcode = '22023';
  end if;
  if p_time_from is not null and p_time_to is not null and p_time_to <= p_time_from then
    raise exception 'The end time must be after the start time.' using errcode = '22023';
  end if;
end;
$$;

-- Insert a student from a JSON payload (Add Student, import).
create function private.insert_student(
  p jsonb,
  p_via public.created_via,
  p_status public.student_status,
  p_existing boolean
)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.students;
begin
  insert into public.students (
    first_name, last_name, date_of_birth, gender, country_of_origin, languages, quran_level,
    memorized, guardian_name, email, phone, address, needs_transport, uses_transport, referral, referral_other,
    existing_student, admission_fee_due, status, created_via
  ) values (
    private.jtext(p, 'first_name'), private.jtext(p, 'last_name'),
    (private.jtext(p, 'date_of_birth'))::date,
    (private.jtext(p, 'gender'))::public.gender,
    private.jtext(p, 'country_of_origin'),
    coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'languages', '[]'::jsonb))), '{}'),
    (private.jtext(p, 'quran_level'))::public.quran_level,
    private.jtext(p, 'memorized'),
    private.jtext(p, 'guardian_name'),
    lower(private.jtext(p, 'email')),
    private.jtext(p, 'phone'),
    private.jtext(p, 'address'),
    coalesce((p ->> 'needs_transport')::boolean, false),
    coalesce((p ->> 'needs_transport')::boolean, false),
    (private.jtext(p, 'referral'))::public.referral_source,
    private.jtext(p, 'referral_other'),
    p_existing,
    not p_existing,
    p_status,
    p_via
  ) returning * into v_row;
  return v_row;
end;
$$;

create function private.insert_enrollment(
  p jsonb,
  p_student_id uuid,
  p_via public.created_via,
  p_start date
)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.enrollments;
begin
  insert into public.enrollments (
    student_id, course_id, track_id, classes_per_week, preferred_days, time_from, time_to,
    teacher_pref, start_month, created_via
  ) values (
    p_student_id,
    (private.jtext(p, 'course_id'))::uuid,
    (private.jtext(p, 'track_id'))::uuid,
    (p ->> 'classes_per_week')::integer,
    private.days_from(p),
    (private.jtext(p, 'time_from'))::time,
    (private.jtext(p, 'time_to'))::time,
    coalesce((private.jtext(p, 'teacher_pref'))::public.teacher_pref, 'none'),
    p_start,
    p_via
  ) returning * into v_row;
  return v_row;
end;
$$;

-- Lock, check and redeem a coupon on an enrollment. Returns the redemption.
create function private.redeem_coupon(
  p_code text,
  p_enrollment public.enrollments,
  p_source text,
  p_zakat_declared boolean
)
returns public.coupon_redemptions
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_coupon public.coupons;
  v_problem text;
  v_fee integer;
  v_row public.coupon_redemptions;
begin
  select * into v_coupon from public.coupons c where c.code = private.normalize_code(p_code) for update;
  v_problem := private.coupon_problem(v_coupon, p_enrollment.course_id);
  if v_problem is not null then
    raise exception '%', private.coupon_message(v_problem) using errcode = '22023', hint = 'coupon_' || v_problem;
  end if;
  if v_coupon.fund = 'zakat' and p_source = 'form' and not coalesce(p_zakat_declared, false) then
    raise exception 'Please confirm the Zakat declaration to use this coupon.' using errcode = '22023';
  end if;
  if p_enrollment.agreed_fee is not null then
    raise exception 'This course has an agreed fee. Remove the agreed fee before applying a coupon.' using errcode = '22023';
  end if;

  v_fee := coalesce(public.fee_for_month('tuition', p_enrollment.course_id, private.current_month()), 0);
  insert into public.coupon_redemptions
    (coupon_id, enrollment_id, student_id, discount_amount, zakat_declared, source, redeemed_by)
  values
    (v_coupon.id, p_enrollment.id, p_enrollment.student_id,
     private.coupon_discount(v_coupon.kind, v_coupon.value, v_fee),
     coalesce(p_zakat_declared, false), p_source, (select auth.uid()))
  returning * into v_row;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- submit_enrollment: the public form (server only, secret key). Spec 4.4 + 5.4.
-- ---------------------------------------------------------------------------
create function public.submit_enrollment(p jsonb, p_coupon_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(private.jtext(p, 'email'));
  v_key text := private.name_key(private.jtext(p, 'first_name'), private.jtext(p, 'last_name'));
  v_course_id uuid := (private.jtext(p, 'course_id'))::uuid;
  v_track_id uuid := (private.jtext(p, 'track_id'))::uuid;
  v_classes integer := (p ->> 'classes_per_week')::integer;
  v_days public.weekday[] := private.days_from(p);
  v_existing boolean := coalesce((p ->> 'existing_student')::boolean, false);
  v_code text := private.normalize_code(p_coupon_code);
  v_quote jsonb;
  v_student public.students;
  v_enrollment public.enrollments;
  v_same public.enrollments;
  v_redemption public.coupon_redemptions;
  v_review boolean;
  v_review_reason text;
  v_outcome text;
  v_course_name text;
  v_track_name text;
  v_name text;
  v_others jsonb;
  v_coupon_ignored boolean := false;
begin
  if (select auth.role()) <> 'service_role' then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  perform private.mark_rpc();

  perform private.check_student(p, true);
  perform private.check_enrollment(v_course_id, v_track_id, v_classes, v_days,
    (private.jtext(p, 'time_from'))::time, (private.jtext(p, 'time_to'))::time, true);

  v_quote := public.quote_enrollment(v_course_id, v_code, v_existing);
  if v_quote ->> 'coupon_error' is not null then
    raise exception '%', v_quote ->> 'coupon_message' using errcode = '22023', hint = 'coupon_' || (v_quote ->> 'coupon_error');
  end if;

  v_review := v_code is not null or (v_quote ->> 'monthly_fee')::integer = 0;
  v_review_reason := case
    when v_code is not null then 'Scholarship coupon used'
    when (v_quote ->> 'monthly_fee')::integer = 0 then 'Total is ₩0'
  end;

  select c.name into v_course_name from public.courses c where c.id = v_course_id;
  select t.name into v_track_name from public.tracks t where t.id = v_track_id;
  v_name := private.jtext(p, 'first_name') || ' ' || private.jtext(p, 'last_name');

  -- Returning student? Same name (ignoring case, spaces, punctuation) and email.
  select * into v_student from public.students s
    where s.name_key = v_key and s.email = v_email
    order by s.archived_at nulls first, s.registered_at
    limit 1
    for update;

  if not found then
    -- New student --------------------------------------------------------
    v_student := private.insert_student(p, 'website',
      case when v_review then 'pending_review' else 'pending' end::public.student_status, v_existing);
    update public.students set review_reason = v_review_reason where id = v_student.id returning * into v_student;
    v_enrollment := private.insert_enrollment(p, v_student.id, 'website', null);
    if v_code is not null then
      v_redemption := private.redeem_coupon(v_code, v_enrollment, 'form', (p ->> 'zakat_declared')::boolean);
    end if;
    v_outcome := 'new';

    perform private.notify(
      case when v_review then 'needs_review' else 'new_enrollment' end::public.notification_kind,
      case when v_review then 'New application needs review: ' else 'New application: ' end
        || v_name || ' — ' || v_course_name || coalesce(' · ' || v_track_name, ''),
      v_review_reason, v_student.id, v_enrollment.id,
      jsonb_build_object('outcome', v_outcome, 'monthly_fee', v_quote -> 'monthly_fee'));
    perform private.audit('student.submit', v_student.id,
      jsonb_build_object('via', 'website', 'outcome', v_outcome, 'enrollment_id', v_enrollment.id,
                         'course', v_course_name, 'coupon', v_code));
  else
    -- Returning student ----------------------------------------------------
    -- Use the name on file, not the spelling typed this time.
    v_name := v_student.first_name || ' ' || v_student.last_name;
    select * into v_same from public.enrollments e
      where e.student_id = v_student.id and e.course_id = v_course_id
      order by private.enrollment_is_open(e.start_month, e.end_month) desc, e.created_at desc
      limit 1
      for update;

    if v_same.id is not null
       and private.enrollment_is_open(v_same.start_month, v_same.end_month)
       and v_student.status not in ('left', 'cancelled') then
      -- Same course, still active: contact, guardian, birth date and schedule only.
      update public.students set
        guardian_name = coalesce(private.jtext(p, 'guardian_name'), guardian_name),
        phone = private.jtext(p, 'phone'),
        address = coalesce(private.jtext(p, 'address'), address),
        date_of_birth = (private.jtext(p, 'date_of_birth'))::date,
        archived_at = null, archived_by = null,
        reenrolled_at = now()
      where id = v_student.id returning * into v_student;

      perform private.check_enrollment(v_course_id, v_same.track_id, v_classes, v_days,
        (private.jtext(p, 'time_from'))::time, (private.jtext(p, 'time_to'))::time, true);
      update public.enrollments set
        classes_per_week = v_classes,
        preferred_days = v_days,
        time_from = (private.jtext(p, 'time_from'))::time,
        time_to = (private.jtext(p, 'time_to'))::time,
        teacher_pref = coalesce((private.jtext(p, 'teacher_pref'))::public.teacher_pref, teacher_pref)
      where id = v_same.id returning * into v_enrollment;

      v_coupon_ignored := v_code is not null;
      v_outcome := 'updated';
      perform private.notify('reenrollment',
        'Re-enrollment matched an existing record: ' || v_name || ' — ' || v_course_name,
        'Contact, birth date and schedule answers were updated. Fee and billing were not changed.'
          || case when v_coupon_ignored then ' The coupon on the form was not applied.' else '' end,
        v_student.id, v_enrollment.id, jsonb_build_object('outcome', v_outcome, 'coupon_ignored', v_code));

    elsif v_same.id is not null then
      -- Same course, not active (left, cancelled, ended, never billed):
      -- apply the whole submission as an existing student's enrollment.
      update public.students set
        first_name = private.jtext(p, 'first_name'),
        last_name = private.jtext(p, 'last_name'),
        date_of_birth = (private.jtext(p, 'date_of_birth'))::date,
        gender = (private.jtext(p, 'gender'))::public.gender,
        country_of_origin = private.jtext(p, 'country_of_origin'),
        languages = coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'languages', '[]'::jsonb))), '{}'),
        quran_level = (private.jtext(p, 'quran_level'))::public.quran_level,
        memorized = private.jtext(p, 'memorized'),
        guardian_name = private.jtext(p, 'guardian_name'),
        phone = private.jtext(p, 'phone'),
        address = private.jtext(p, 'address'),
        needs_transport = coalesce((p ->> 'needs_transport')::boolean, false),
        referral = (private.jtext(p, 'referral'))::public.referral_source,
        referral_other = private.jtext(p, 'referral_other'),
        existing_student = true,
        -- admission_fee_due unchanged: billed once per student (Phase 3 clears it when billed).
        status = 'pending_review',
        review_reason = coalesce(v_review_reason, 'Re-enrollment'),
        left_on = null,
        archived_at = null, archived_by = null,
        reenrolled_at = now()
      where id = v_student.id returning * into v_student;

      if v_same.start_month is null then
        -- Never started: reuse the enrollment.
        update public.coupon_redemptions set removed_at = now()
          where enrollment_id = v_same.id and removed_at is null and v_code is not null;
        update public.enrollments set
          track_id = v_track_id,
          classes_per_week = v_classes,
          preferred_days = v_days,
          time_from = (private.jtext(p, 'time_from'))::time,
          time_to = (private.jtext(p, 'time_to'))::time,
          teacher_pref = coalesce((private.jtext(p, 'teacher_pref'))::public.teacher_pref, 'none'),
          end_month = null
        where id = v_same.id returning * into v_enrollment;
      else
        -- Started before: keep it as history and open a new enrollment.
        v_enrollment := private.insert_enrollment(p, v_student.id, 'website', null);
      end if;
      if v_code is not null then
        v_redemption := private.redeem_coupon(v_code, v_enrollment, 'form', (p ->> 'zakat_declared')::boolean);
      end if;

      v_outcome := 'reenrolled';
      perform private.notify('reenrollment',
        'Re-enrollment: ' || v_name || ' — ' || v_course_name || coalesce(' · ' || v_track_name, ''),
        'A returning student applied again for the same course. Marked Pending review as an existing student.',
        v_student.id, v_enrollment.id, jsonb_build_object('outcome', v_outcome));

    else
      -- Different course: a new enrollment on the same profile.
      select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'course', c.name)), '[]'::jsonb)
        into v_others
        from public.enrollments e left join public.courses c on c.id = e.course_id
        where e.student_id = v_student.id and private.enrollment_is_open(e.start_month, e.end_month);

      if v_student.status in ('left', 'cancelled') then
        update public.students set
          guardian_name = coalesce(private.jtext(p, 'guardian_name'), guardian_name),
          phone = private.jtext(p, 'phone'),
          address = coalesce(private.jtext(p, 'address'), address),
          date_of_birth = (private.jtext(p, 'date_of_birth'))::date,
          needs_transport = coalesce((p ->> 'needs_transport')::boolean, needs_transport),
          existing_student = true,
          -- admission_fee_due unchanged: billed once per student (Phase 3 clears it when billed).
          status = case when v_review then 'pending_review' else 'pending' end::public.student_status,
          review_reason = v_review_reason,
          left_on = null,
          archived_at = null, archived_by = null,
          reenrolled_at = now()
        where id = v_student.id returning * into v_student;
      else
        update public.students set
          guardian_name = coalesce(private.jtext(p, 'guardian_name'), guardian_name),
          phone = private.jtext(p, 'phone'),
          address = coalesce(private.jtext(p, 'address'), address),
          date_of_birth = (private.jtext(p, 'date_of_birth'))::date,
          status = case when v_review and status in ('pending', 'contacted') then 'pending_review' else status end,
          review_reason = coalesce(v_review_reason, review_reason),
          archived_at = null, archived_by = null,
          reenrolled_at = now()
        where id = v_student.id returning * into v_student;
      end if;

      v_enrollment := private.insert_enrollment(p, v_student.id, 'website', null);
      if v_code is not null then
        v_redemption := private.redeem_coupon(v_code, v_enrollment, 'form', (p ->> 'zakat_declared')::boolean);
      end if;
      v_outcome := 'second_course';

      if jsonb_array_length(v_others) > 0 then
        perform private.notify('second_course',
          v_name || ' enrolled in ' || v_course_name || '. Close the previous course '
            || (select string_agg(x ->> 'course', ', ') from jsonb_array_elements(v_others) x) || '?',
          'The previous course keeps billing until an admin chooses Close or Keep both.',
          v_student.id, v_enrollment.id,
          jsonb_build_object('outcome', v_outcome, 'previous', v_others, 'new_course', v_course_name),
          'open');
      else
        perform private.notify('reenrollment',
          'Re-enrollment: ' || v_name || ' — ' || v_course_name || coalesce(' · ' || v_track_name, ''),
          'A returning student applied for a new course.',
          v_student.id, v_enrollment.id, jsonb_build_object('outcome', v_outcome));
      end if;
    end if;

    perform private.audit('student.submit', v_student.id,
      jsonb_build_object('via', 'website', 'outcome', v_outcome, 'enrollment_id', v_enrollment.id,
                         'course', v_course_name, 'coupon', case when v_coupon_ignored then null else v_code end));
  end if;

  return jsonb_build_object(
    'outcome', v_outcome,
    'student_id', v_student.id,
    'student_no', v_student.student_no,
    'enrollment_id', v_enrollment.id,
    'status', v_student.status,
    'course', v_course_name,
    'track', v_track_name,
    'quote', v_quote,
    'admission_fee_due', v_student.admission_fee_due and v_outcome in ('new', 'reenrolled'),
    'coupon_applied', v_redemption.id is not null
  );
end;
$$;
revoke all on function public.submit_enrollment(jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_enrollment(jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- Admin: add a student by hand (spec 5.6)
-- ---------------------------------------------------------------------------
create function public.admin_add_student(p jsonb)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_enrollment public.enrollments;
  v_existing boolean := coalesce((p ->> 'existing_student')::boolean, true);
  v_status public.student_status := coalesce((private.jtext(p, 'status'))::public.student_status, 'enrolled');
  v_dup integer;
  v_agreed integer := (private.jtext(p, 'agreed_fee'))::integer;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if v_status not in ('pending', 'contacted', 'enrolled') then
    raise exception 'Choose Pending, Contacted or Enrolled.' using errcode = '22023';
  end if;
  perform private.check_student(p, false);
  perform private.check_enrollment((private.jtext(p, 'course_id'))::uuid, (private.jtext(p, 'track_id'))::uuid,
    (p ->> 'classes_per_week')::integer, private.days_from(p),
    (private.jtext(p, 'time_from'))::time, (private.jtext(p, 'time_to'))::time, false);
  if (private.jtext(p, 'course_id')) is null then
    raise exception 'Choose a course.' using errcode = '22023';
  end if;

  select s.student_no into v_dup from public.students s
    where s.name_key = private.name_key(private.jtext(p, 'first_name'), private.jtext(p, 'last_name'))
      and s.email = lower(private.jtext(p, 'email'))
    limit 1;
  if found then
    raise exception 'A student with this name and email already exists (#%).', v_dup
      using errcode = '23505', hint = 'duplicate_student';
  end if;

  v_student := private.insert_student(p, 'admin', v_status, v_existing);
  v_enrollment := private.insert_enrollment(p, v_student.id, 'admin',
    case when v_status = 'enrolled' then private.current_month() end);

  if v_agreed is not null then
    update public.enrollments set
      agreed_fee = v_agreed,
      agreed_fee_fund = coalesce((private.jtext(p, 'agreed_fee_fund'))::public.discount_fund, 'not_set')
    where id = v_enrollment.id returning * into v_enrollment;
  end if;

  if private.jtext(p, 'note') is not null then
    insert into public.student_notes (student_id, body, author_id)
    values (v_student.id, private.jtext(p, 'note'), (select auth.uid()));
  end if;

  perform private.audit('student.create', v_student.id,
    jsonb_build_object('via', 'admin', 'student_no', v_student.student_no, 'name',
      v_student.first_name || ' ' || v_student.last_name, 'status', v_status,
      'enrollment_id', v_enrollment.id, 'agreed_fee', v_agreed,
      'agreed_fee_fund', v_enrollment.agreed_fee_fund), v_agreed);
  return v_student;
end;
$$;
revoke all on function public.admin_add_student(jsonb) from public, anon;
grant execute on function public.admin_add_student(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: import students (spec 5.7). Rows were validated by the server;
-- each row is checked again here. Duplicates are skipped, not imported.
-- ---------------------------------------------------------------------------
create function public.import_students(p_rows jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_index integer := 0;
  v_imported integer := 0;
  v_skipped jsonb := '[]'::jsonb;
  v_student public.students;
  v_enrollment public.enrollments;
  v_course uuid;
  v_agreed integer;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'There are no rows to import.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 500 then
    raise exception 'Import at most 500 rows at a time.' using errcode = '22023';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    if exists (
      select 1 from public.students s
      where s.name_key = private.name_key(private.jtext(v_row, 'first_name'), private.jtext(v_row, 'last_name'))
        and s.email = lower(private.jtext(v_row, 'email'))
    ) then
      v_skipped := v_skipped || jsonb_build_object('row', coalesce((v_row ->> 'row')::integer, v_index),
        'reason', 'A student with this name and email already exists.');
      continue;
    end if;

    perform private.check_student(v_row, false);
    v_course := (private.jtext(v_row, 'course_id'))::uuid;
    perform private.check_enrollment(v_course, (private.jtext(v_row, 'track_id'))::uuid,
      coalesce((v_row ->> 'classes_per_week')::integer, 1), private.days_from(v_row),
      (private.jtext(v_row, 'time_from'))::time, (private.jtext(v_row, 'time_to'))::time, false);

    v_student := private.insert_student(v_row, 'import', 'enrolled', true);
    v_enrollment := private.insert_enrollment(
      v_row || jsonb_build_object('classes_per_week', coalesce((v_row ->> 'classes_per_week')::integer, 1)),
      v_student.id, 'import', private.current_month());
    v_agreed := (private.jtext(v_row, 'agreed_fee'))::integer;
    if v_agreed is not null then
      update public.enrollments set
        agreed_fee = v_agreed,
        agreed_fee_fund = coalesce((private.jtext(v_row, 'agreed_fee_fund'))::public.discount_fund, 'not_set')
      where id = v_enrollment.id;
    end if;
    if private.jtext(v_row, 'note') is not null then
      insert into public.student_notes (student_id, body, author_id)
      values (v_student.id, private.jtext(v_row, 'note'), (select auth.uid()));
    end if;
    perform private.audit('student.create', v_student.id,
      jsonb_build_object('via', 'import', 'student_no', v_student.student_no,
        'name', v_student.first_name || ' ' || v_student.last_name, 'needs_course', v_course is null,
        'agreed_fee', v_agreed), v_agreed);
    v_imported := v_imported + 1;
  end loop;

  perform private.audit('student.import', null,
    jsonb_build_object('imported', v_imported, 'skipped', jsonb_array_length(v_skipped)),
    null, null, 'import', 'students');
  if v_imported > 0 then
    perform private.notify('import_done', 'Import finished: ' || v_imported || ' student(s) added',
      case when jsonb_array_length(v_skipped) > 0
        then jsonb_array_length(v_skipped) || ' duplicate row(s) skipped.' end,
      null, null, jsonb_build_object('imported', v_imported, 'skipped', v_skipped));
  end if;
  return jsonb_build_object('imported', v_imported, 'skipped', v_skipped);
end;
$$;
revoke all on function public.import_students(jsonb) from public, anon;
grant execute on function public.import_students(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: profile actions (spec 5.3)
-- ---------------------------------------------------------------------------
create function private.lock_student(p_id uuid)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.students;
begin
  select * into v_row from public.students where id = p_id for update;
  if not found then
    raise exception 'Student not found.' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create function public.update_student_details(p_id uuid, p jsonb)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
  v_changes jsonb;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  perform private.check_student(p, false);

  update public.students set
    first_name = private.jtext(p, 'first_name'),
    last_name = private.jtext(p, 'last_name'),
    date_of_birth = (private.jtext(p, 'date_of_birth'))::date,
    gender = (private.jtext(p, 'gender'))::public.gender,
    country_of_origin = private.jtext(p, 'country_of_origin'),
    languages = coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'languages', '[]'::jsonb))), '{}'),
    quran_level = (private.jtext(p, 'quran_level'))::public.quran_level,
    memorized = private.jtext(p, 'memorized'),
    guardian_name = private.jtext(p, 'guardian_name'),
    email = lower(private.jtext(p, 'email')),
    phone = private.jtext(p, 'phone'),
    address = private.jtext(p, 'address'),
    referral = (private.jtext(p, 'referral'))::public.referral_source,
    referral_other = private.jtext(p, 'referral_other')
  where id = p_id returning * into v_new;

  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', to_jsonb(v_old) -> k, 'to', to_jsonb(v_new) -> k)), '{}'::jsonb)
    into v_changes
    from jsonb_object_keys(to_jsonb(v_new)) as k
    where k not in ('updated_at', 'name_key') and (to_jsonb(v_old) -> k) is distinct from (to_jsonb(v_new) -> k);
  if v_changes <> '{}'::jsonb then
    perform private.audit('student.update_details', p_id, jsonb_build_object('changes', v_changes));
  end if;
  return v_new;
end;
$$;
revoke all on function public.update_student_details(uuid, jsonb) from public, anon;
grant execute on function public.update_student_details(uuid, jsonb) to authenticated;

create function public.set_student_status(
  p_id uuid,
  p_status public.student_status,
  p_note text,
  p_left_on date
)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
  v_month date := private.current_month();
  v_end date;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if p_note is not null and length(p_note) > 2000 then
    raise exception 'The note is too long (2,000 characters at most).' using errcode = '22023';
  end if;

  if p_status = 'left' then
    if p_left_on is null then
      raise exception 'Give the date the student left.' using errcode = '22023';
    end if;
    if p_left_on < private.seoul_today() - 400 or p_left_on > private.seoul_today() + 400 then
      raise exception 'The end date must be within about a year of today.' using errcode = '22023';
    end if;
    v_end := date_trunc('month', p_left_on)::date;
    -- Open courses end at the month the student left (billing stops after it).
    update public.enrollments set end_month = greatest(v_end, start_month)
    where student_id = p_id and start_month is not null
      and private.enrollment_is_open(start_month, end_month);
    update public.enrollments set end_month = v_month
    where student_id = p_id and start_month is null and end_month is null;
  elsif p_status = 'enrolled' then
    if not exists (select 1 from public.enrollments e
                   where e.student_id = p_id and e.course_id is not null
                     and private.enrollment_is_open(e.start_month, e.end_month)) then
      raise exception 'This student has no open course. Add a course first.' using errcode = '22023';
    end if;
    update public.enrollments set start_month = v_month
    where student_id = p_id and start_month is null and end_month is null and course_id is not null;
  elsif p_status = 'cancelled' then
    update public.enrollments set end_month = v_month
    where student_id = p_id and start_month is null and end_month is null;
  end if;

  update public.students set
    status = p_status,
    left_on = case when p_status = 'left' then p_left_on end,
    review_reason = case when p_status = 'pending_review' then review_reason end
  where id = p_id returning * into v_new;

  if p_note is not null and btrim(p_note) <> '' then
    insert into public.student_notes (student_id, body, author_id)
    values (p_id, btrim(p_note), (select auth.uid()));
  end if;
  perform private.audit('student.status_change', p_id,
    jsonb_build_object('from', v_old.status, 'to', p_status, 'left_on', p_left_on), null, p_note);
  return v_new;
end;
$$;
revoke all on function public.set_student_status(uuid, public.student_status, text, date) from public, anon;
grant execute on function public.set_student_status(uuid, public.student_status, text, date) to authenticated;

create function public.set_existing_student(p_id uuid, p_existing boolean)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if v_old.existing_student = p_existing then
    return v_old;
  end if;
  update public.students set
    existing_student = p_existing,
    admission_fee_due = case when private.student_was_billed(p_id) then admission_fee_due else not p_existing end
  where id = p_id returning * into v_new;
  perform private.audit('student.existing_change', p_id,
    jsonb_build_object('existing_student', p_existing, 'admission_fee_due', v_new.admission_fee_due));
  return v_new;
end;
$$;
revoke all on function public.set_existing_student(uuid, boolean) from public, anon;
grant execute on function public.set_existing_student(uuid, boolean) to authenticated;

create function public.set_admission_kit(p_id uuid, p_books_given_on date, p_bag_given_on date)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if p_books_given_on > private.seoul_today() or p_bag_given_on > private.seoul_today() then
    raise exception 'The date cannot be in the future.' using errcode = '22023';
  end if;
  update public.students set books_given_on = p_books_given_on, bag_given_on = p_bag_given_on
  where id = p_id returning * into v_new;
  if v_old.books_given_on is distinct from p_books_given_on or v_old.bag_given_on is distinct from p_bag_given_on then
    perform private.audit('student.admission_kit', p_id,
      jsonb_build_object('books_given_on', p_books_given_on, 'bag_given_on', p_bag_given_on,
                         'was', jsonb_build_object('books_given_on', v_old.books_given_on, 'bag_given_on', v_old.bag_given_on)));
  end if;
  return v_new;
end;
$$;
revoke all on function public.set_admission_kit(uuid, date, date) from public, anon;
grant execute on function public.set_admission_kit(uuid, date, date) to authenticated;

create function public.set_transport(
  p_id uuid,
  p_uses boolean,
  p_pickup_note text,
  p_free boolean,
  p_condition text,
  p_note text
)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
  v_free boolean := coalesce(p_uses, false) and coalesce(p_free, false);
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if v_free then
    if p_condition is null or not exists (
      select 1 from public.settings s, jsonb_array_elements_text(s.value -> 'free_conditions') c
      where s.key = 'transport' and c = p_condition
    ) then
      raise exception 'Choose the condition for free transport.' using errcode = '22023';
    end if;
  end if;
  if coalesce(p_uses, false) and v_old.address is null then
    raise exception 'Add the student''s address before turning on school transport.' using errcode = '22023';
  end if;

  update public.students set
    uses_transport = coalesce(p_uses, false),
    pickup_note = case when coalesce(p_uses, false) then nullif(btrim(p_pickup_note), '') end,
    free_transport = v_free,
    free_transport_condition = case when v_free then p_condition end,
    free_transport_note = case when v_free then nullif(btrim(p_note), '') end,
    free_transport_by = case
      when v_free and (not v_old.free_transport or v_old.free_transport_condition is distinct from p_condition)
        then (select auth.uid())
      when v_free then v_old.free_transport_by end,
    free_transport_at = case
      when v_free and (not v_old.free_transport or v_old.free_transport_condition is distinct from p_condition)
        then now()
      when v_free then v_old.free_transport_at end
  where id = p_id returning * into v_new;

  perform private.audit('student.transport', p_id,
    jsonb_build_object('uses_transport', v_new.uses_transport, 'free_transport', v_new.free_transport,
      'condition', v_new.free_transport_condition, 'pickup_note', v_new.pickup_note,
      'was', jsonb_build_object('uses_transport', v_old.uses_transport, 'free_transport', v_old.free_transport,
                                'condition', v_old.free_transport_condition)),
    null, p_note);
  return v_new;
end;
$$;
revoke all on function public.set_transport(uuid, boolean, text, boolean, text, text) from public, anon;
grant execute on function public.set_transport(uuid, boolean, text, boolean, text, text) to authenticated;

create function public.archive_student(p_id uuid)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if v_old.archived_at is not null then
    return v_old;
  end if;
  if v_old.status = 'enrolled' or exists (
    select 1 from public.enrollments e
    where e.student_id = p_id and e.start_month is not null
      and (e.end_month is null or e.end_month >= private.current_month())
  ) then
    raise exception 'This student still has active billing. Mark them Left first; you can archive after their last billed month.'
      using errcode = '22023';
  end if;
  update public.students set archived_at = now(), archived_by = (select auth.uid())
  where id = p_id returning * into v_new;
  perform private.audit('student.archive', p_id, jsonb_build_object('status', v_new.status));
  return v_new;
end;
$$;
revoke all on function public.archive_student(uuid) from public, anon;
grant execute on function public.archive_student(uuid) to authenticated;

create function public.restore_student(p_id uuid)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if v_old.archived_at is null then
    return v_old;
  end if;
  update public.students set archived_at = null, archived_by = null
  where id = p_id returning * into v_new;
  perform private.audit('student.restore', p_id, jsonb_build_object('status', v_new.status));
  return v_new;
end;
$$;
revoke all on function public.restore_student(uuid) from public, anon;
grant execute on function public.restore_student(uuid) to authenticated;

create function public.delete_student(p_id uuid, p_typed_name text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can delete a student.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  v_old := private.lock_student(p_id);
  if lower(regexp_replace(btrim(coalesce(p_typed_name, '')), '\s+', ' ', 'g'))
     <> lower(v_old.first_name || ' ' || v_old.last_name) then
    raise exception 'Type the student''s full name exactly to confirm.' using errcode = '22023';
  end if;
  if private.student_was_billed(p_id) then
    raise exception 'This student was billed. Archive the record instead; billed records are never deleted.'
      using errcode = '42501';
  end if;

  perform private.audit('student.delete', p_id,
    jsonb_build_object('student_no', v_old.student_no, 'name', v_old.first_name || ' ' || v_old.last_name,
                       'email', v_old.email, 'status', v_old.status));
  update public.notifications set action_state = 'void'
    where student_id = p_id and action_state = 'open';
  delete from public.students where id = p_id;
end;
$$;
revoke all on function public.delete_student(uuid, text) from public, anon;
grant execute on function public.delete_student(uuid, text) to authenticated;

create function public.add_student_note(p_id uuid, p_body text)
returns public.student_notes
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.student_notes;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  perform private.lock_student(p_id);
  if p_body is null or length(btrim(p_body)) = 0 or length(p_body) > 2000 then
    raise exception 'Write a note (up to 2,000 characters).' using errcode = '22023';
  end if;
  insert into public.student_notes (student_id, body, author_id)
  values (p_id, btrim(p_body), (select auth.uid())) returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.add_student_note(uuid, text) from public, anon;
grant execute on function public.add_student_note(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: courses on a profile
-- ---------------------------------------------------------------------------
create function private.lock_enrollment(p_id uuid)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.enrollments;
begin
  select * into v_row from public.enrollments where id = p_id for update;
  if not found then
    raise exception 'Course enrollment not found.' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create function public.add_enrollment(p_student_id uuid, p jsonb, p_start boolean)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_row public.enrollments;
  v_course uuid := (private.jtext(p, 'course_id'))::uuid;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_student := private.lock_student(p_student_id);
  if v_course is null then
    raise exception 'Choose a course.' using errcode = '22023';
  end if;
  if exists (select 1 from public.enrollments e
             where e.student_id = p_student_id and e.course_id = v_course
               and private.enrollment_is_open(e.start_month, e.end_month)) then
    raise exception 'The student already has this course open.' using errcode = '22023';
  end if;
  perform private.check_enrollment(v_course, (private.jtext(p, 'track_id'))::uuid,
    (p ->> 'classes_per_week')::integer, private.days_from(p),
    (private.jtext(p, 'time_from'))::time, (private.jtext(p, 'time_to'))::time, false);
  v_row := private.insert_enrollment(p, p_student_id, 'admin',
    case when coalesce(p_start, false) then private.current_month() end);
  perform private.audit('enrollment.add', p_student_id,
    jsonb_build_object('enrollment_id', v_row.id, 'course_id', v_course, 'track_id', v_row.track_id,
                       'start_month', v_row.start_month));
  return v_row;
end;
$$;
revoke all on function public.add_enrollment(uuid, jsonb, boolean) from public, anon;
grant execute on function public.add_enrollment(uuid, jsonb, boolean) to authenticated;

create function public.update_enrollment(p_id uuid, p jsonb)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
  v_course uuid;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_enrollment(p_id);
  v_course := coalesce((private.jtext(p, 'course_id'))::uuid, v_old.course_id);
  if v_old.course_id is not null and v_course is distinct from v_old.course_id then
    raise exception 'To change the course, end this course and add the new one.' using errcode = '22023';
  end if;
  perform private.check_enrollment(v_course, (private.jtext(p, 'track_id'))::uuid,
    (p ->> 'classes_per_week')::integer, private.days_from(p),
    (private.jtext(p, 'time_from'))::time, (private.jtext(p, 'time_to'))::time, false);

  update public.enrollments set
    course_id = v_course,
    track_id = (private.jtext(p, 'track_id'))::uuid,
    classes_per_week = (p ->> 'classes_per_week')::integer,
    preferred_days = private.days_from(p),
    time_from = (private.jtext(p, 'time_from'))::time,
    time_to = (private.jtext(p, 'time_to'))::time,
    teacher_pref = coalesce((private.jtext(p, 'teacher_pref'))::public.teacher_pref, 'none')
  where id = p_id returning * into v_new;

  perform private.audit('enrollment.update', v_old.student_id,
    jsonb_build_object('enrollment_id', p_id,
      'from', jsonb_build_object('course_id', v_old.course_id, 'track_id', v_old.track_id,
        'classes_per_week', v_old.classes_per_week, 'preferred_days', v_old.preferred_days,
        'time_from', v_old.time_from, 'time_to', v_old.time_to, 'teacher_pref', v_old.teacher_pref),
      'to', jsonb_build_object('course_id', v_new.course_id, 'track_id', v_new.track_id,
        'classes_per_week', v_new.classes_per_week, 'preferred_days', v_new.preferred_days,
        'time_from', v_new.time_from, 'time_to', v_new.time_to, 'teacher_pref', v_new.teacher_pref)));
  return v_new;
end;
$$;
revoke all on function public.update_enrollment(uuid, jsonb) from public, anon;
grant execute on function public.update_enrollment(uuid, jsonb) to authenticated;

create function public.start_enrollment(p_id uuid, p_month date)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
  v_month date := date_trunc('month', p_month)::date;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_enrollment(p_id);
  if v_old.start_month is not null then
    raise exception 'This course has already started.' using errcode = '22023';
  end if;
  if v_old.course_id is null then
    raise exception 'Set the course before starting it.' using errcode = '22023';
  end if;
  if v_month is null or v_month < private.current_month() or v_month > (private.current_month() + interval '1 month')::date then
    raise exception 'A course can start this month or next month.' using errcode = '22023';
  end if;
  update public.enrollments set start_month = v_month, end_month = null
  where id = p_id returning * into v_new;
  perform private.audit('enrollment.start', v_old.student_id,
    jsonb_build_object('enrollment_id', p_id, 'start_month', v_month));
  return v_new;
end;
$$;
revoke all on function public.start_enrollment(uuid, date) from public, anon;
grant execute on function public.start_enrollment(uuid, date) to authenticated;

-- Ends a course at the end of a month (billing never stops mid-month).
-- A course that never started is cancelled.
create function public.end_enrollment(p_id uuid, p_last_month date, p_reason text)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
  v_month date := coalesce(date_trunc('month', p_last_month)::date, private.current_month());
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_enrollment(p_id);
  if not private.enrollment_is_open(v_old.start_month, v_old.end_month) then
    raise exception 'This course has already ended.' using errcode = '22023';
  end if;
  if v_old.start_month is null then
    v_month := private.current_month();
  elsif v_month < private.current_month() then
    raise exception 'The last month cannot be in the past.' using errcode = '22023';
  elsif v_month < v_old.start_month then
    v_month := v_old.start_month;
  end if;
  update public.enrollments set end_month = v_month where id = p_id returning * into v_new;
  perform private.audit(case when v_old.start_month is null then 'enrollment.cancel' else 'enrollment.end' end,
    v_old.student_id, jsonb_build_object('enrollment_id', p_id, 'last_month', v_month), null, p_reason);
  return v_new;
end;
$$;
revoke all on function public.end_enrollment(uuid, date, text) from public, anon;
grant execute on function public.end_enrollment(uuid, date, text) to authenticated;

create function public.set_agreed_fee(p_enrollment_id uuid, p_amount integer, p_fund public.discount_fund)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_old := private.lock_enrollment(p_enrollment_id);
  if p_amount is not null and (p_amount < 0 or p_amount > 10000000) then
    raise exception 'The agreed fee must be a whole number of won between 0 and 10,000,000.' using errcode = '22023';
  end if;
  if p_amount is not null and exists (
    select 1 from public.coupon_redemptions r where r.enrollment_id = p_enrollment_id and r.removed_at is null
  ) then
    raise exception 'This course has a scholarship coupon. Remove the coupon before setting an agreed fee.'
      using errcode = '22023';
  end if;
  update public.enrollments set
    agreed_fee = p_amount,
    agreed_fee_fund = case when p_amount is null then 'not_set' else coalesce(p_fund, 'not_set') end
  where id = p_enrollment_id returning * into v_new;
  perform private.audit('enrollment.agreed_fee', v_old.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'from', v_old.agreed_fee, 'to', p_amount,
                       'fund', v_new.agreed_fee_fund, 'fund_was', v_old.agreed_fee_fund), p_amount);
  return v_new;
end;
$$;
revoke all on function public.set_agreed_fee(uuid, integer, public.discount_fund) from public, anon;
grant execute on function public.set_agreed_fee(uuid, integer, public.discount_fund) to authenticated;

create function public.apply_coupon(p_enrollment_id uuid, p_code text)
returns public.coupon_redemptions
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_enrollment public.enrollments;
  v_row public.coupon_redemptions;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_enrollment := private.lock_enrollment(p_enrollment_id);
  if not private.enrollment_is_open(v_enrollment.start_month, v_enrollment.end_month) then
    raise exception 'This course has ended.' using errcode = '22023';
  end if;
  if exists (select 1 from public.coupon_redemptions r
             where r.enrollment_id = p_enrollment_id and r.removed_at is null) then
    raise exception 'This course already has a coupon. Remove it first.' using errcode = '22023';
  end if;
  v_row := private.redeem_coupon(p_code, v_enrollment, 'admin', false);
  perform private.audit('coupon.apply', v_enrollment.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'code', private.normalize_code(p_code)),
    v_row.discount_amount);
  return v_row;
end;
$$;
revoke all on function public.apply_coupon(uuid, text) from public, anon;
grant execute on function public.apply_coupon(uuid, text) to authenticated;

create function public.remove_coupon(p_enrollment_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_enrollment public.enrollments;
  v_row public.coupon_redemptions;
  v_code text;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  v_enrollment := private.lock_enrollment(p_enrollment_id);
  update public.coupon_redemptions set removed_at = now(), removed_by = (select auth.uid())
  where enrollment_id = p_enrollment_id and removed_at is null
  returning * into v_row;
  if v_row.id is null then
    raise exception 'This course has no coupon.' using errcode = '22023';
  end if;
  select c.code into v_code from public.coupons c where c.id = v_row.coupon_id;
  perform private.audit('coupon.remove', v_enrollment.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'code', v_code), v_row.discount_amount, p_reason);
end;
$$;
revoke all on function public.remove_coupon(uuid, text) from public, anon;
grant execute on function public.remove_coupon(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: "Close the previous course?" (spec 5.4)
-- ---------------------------------------------------------------------------
create function public.resolve_second_course(p_notification_id uuid, p_choice text)
returns public.notifications
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note public.notifications;
  v_prev jsonb;
  v_closed jsonb := '[]'::jsonb;
  v_enrollment public.enrollments;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_choice not in ('close', 'keep') then
    raise exception 'Choose Close or Keep both.' using errcode = '22023';
  end if;
  select * into v_note from public.notifications where id = p_notification_id for update;
  if not found or v_note.kind <> 'second_course' then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
  if v_note.action_state is distinct from 'open' then
    raise exception 'This was already decided.' using errcode = '22023';
  end if;

  if p_choice = 'close' then
    for v_prev in select * from jsonb_array_elements(v_note.data -> 'previous') loop
      select * into v_enrollment from public.enrollments
        where id = (v_prev ->> 'id')::uuid for update;
      if found and private.enrollment_is_open(v_enrollment.start_month, v_enrollment.end_month) then
        update public.enrollments set
          end_month = case when start_month is null then private.current_month()
                           else greatest(private.current_month(), start_month) end
        where id = v_enrollment.id;
        v_closed := v_closed || jsonb_build_object('id', v_enrollment.id, 'course', v_prev ->> 'course',
                                                   'last_month', private.current_month());
      end if;
    end loop;
  end if;

  update public.notifications set
    action_state = case when p_choice = 'close' then 'closed_previous' else 'kept_both' end,
    resolved_by = (select auth.uid()),
    resolved_at = now()
  where id = p_notification_id returning * into v_note;

  insert into public.notification_reads (notification_id, profile_id)
  values (p_notification_id, (select auth.uid())) on conflict do nothing;

  if v_note.student_id is not null then
    perform private.audit(case when p_choice = 'close' then 'enrollment.close_previous' else 'enrollment.keep_both' end,
      v_note.student_id, jsonb_build_object('notification_id', p_notification_id, 'closed', v_closed));
  end if;
  return v_note;
end;
$$;
revoke all on function public.resolve_second_course(uuid, text) from public, anon;
grant execute on function public.resolve_second_course(uuid, text) to authenticated;

create function public.mark_notifications_read(p_ids uuid[])
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_admin();
  insert into public.notification_reads (notification_id, profile_id)
  select n.id, (select auth.uid()) from public.notifications n
  where p_ids is null or n.id = any (p_ids)
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

create function public.unread_notification_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_admin() then (
    select count(*)::integer from public.notifications n
    where not exists (
      select 1 from public.notification_reads r
      where r.notification_id = n.id and r.profile_id = (select auth.uid())
    )
  ) else 0 end;
$$;
revoke all on function public.unread_notification_count() from public, anon;
grant execute on function public.unread_notification_count() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: coupons (spec 9.1)
-- Code format {COURSE}-{YYMMDD}-{RAND4}-{VALUE}, random part without
-- look-alike characters (0/O, 1/I/L).
-- ---------------------------------------------------------------------------
create function private.random_code(p_length integer)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_out text := '';
begin
  for i in 0 .. p_length - 1 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, i) % length(v_alphabet)) + 1, 1);
  end loop;
  return v_out;
end;
$$;

create function public.create_coupon(
  p_occasion text,
  p_course_id uuid,
  p_kind public.coupon_kind,
  p_value integer,
  p_fund public.discount_fund,
  p_expires_on date,
  p_usage_limit integer,
  p_description text
)
returns public.coupons
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prefix text;
  v_code text;
  v_row public.coupons;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_occasion is null or length(btrim(p_occasion)) not between 1 and 120 then
    raise exception 'Give the occasion name (up to 120 characters).' using errcode = '22023';
  end if;
  if p_fund not in ('zakat', 'special') then
    raise exception 'Choose the fund: Zakat or Special.' using errcode = '22023';
  end if;
  if p_kind = 'percent' and (p_value is null or p_value not between 1 and 100) then
    raise exception 'A percentage must be between 1 and 100.' using errcode = '22023';
  end if;
  if p_kind = 'fixed' and (p_value is null or p_value not between 1 and 10000000) then
    raise exception 'A fixed discount must be between ₩1 and ₩10,000,000.' using errcode = '22023';
  end if;
  if p_expires_on is not null and p_expires_on < private.seoul_today() then
    raise exception 'The expiry date cannot be in the past.' using errcode = '22023';
  end if;
  if p_course_id is null then
    v_prefix := 'ALL';
  else
    select c.code into v_prefix from public.courses c where c.id = p_course_id;
    if not found then
      raise exception 'Course not found.' using errcode = 'P0002';
    end if;
  end if;

  for attempt in 1 .. 10 loop
    v_code := v_prefix || '-' || to_char(private.seoul_today(), 'YYMMDD') || '-' || private.random_code(4)
      || '-' || case when p_kind = 'fixed' then 'F' else '' end || p_value::text;
    exit when not exists (select 1 from public.coupons c where c.code = v_code);
    v_code := null;
  end loop;
  if v_code is null then
    raise exception 'Could not create a unique code. Try again.' using errcode = 'P0001';
  end if;

  insert into public.coupons (code, occasion, course_id, kind, value, fund, expires_on, usage_limit, description, created_by)
  values (v_code, btrim(p_occasion), p_course_id, p_kind, p_value, p_fund, p_expires_on,
          coalesce(p_usage_limit, 1), nullif(btrim(p_description), ''), (select auth.uid()))
  returning * into v_row;

  perform private.audit('coupon.create', null,
    jsonb_build_object('code', v_code, 'occasion', v_row.occasion, 'kind', p_kind, 'value', p_value,
                       'fund', p_fund, 'course_id', p_course_id, 'usage_limit', v_row.usage_limit,
                       'expires_on', p_expires_on),
    case when p_kind = 'fixed' then p_value end, null, 'coupon', v_row.id::text);
  return v_row;
end;
$$;
revoke all on function public.create_coupon(text, uuid, public.coupon_kind, integer, public.discount_fund, date, integer, text) from public, anon;
grant execute on function public.create_coupon(text, uuid, public.coupon_kind, integer, public.discount_fund, date, integer, text) to authenticated;

create function public.set_coupon_active(p_id uuid, p_active boolean)
returns public.coupons
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.coupons;
begin
  perform private.require_admin();
  update public.coupons set is_active = p_active where id = p_id returning * into v_row;
  if not found then
    raise exception 'Coupon not found.' using errcode = 'P0002';
  end if;
  perform private.audit(case when p_active then 'coupon.activate' else 'coupon.deactivate' end, null,
    jsonb_build_object('code', v_row.code), null, null, 'coupon', p_id::text);
  return v_row;
end;
$$;
revoke all on function public.set_coupon_active(uuid, boolean) from public, anon;
grant execute on function public.set_coupon_active(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Settings seed for Phase 2
-- ---------------------------------------------------------------------------
update public.settings
  set value = jsonb_set(value, '{free_conditions}',
    case when jsonb_array_length(coalesce(value -> 'free_conditions', '[]'::jsonb)) = 0
         then '["Distance", "Family situation", "Scholarship student"]'::jsonb
         else value -> 'free_conditions' end)
  where key = 'transport';

insert into public.settings (key, value) values
  ('enrollment_form', jsonb_build_object(
    'open', true,
    'intro', 'Darul-Arqam teaches Qur''an, Islamic Studies, languages and character to children and adults in Yangju. Fill in one form for each student, and our team will contact you to confirm the class and schedule.',
    'scholarship_callout', 'Unable to afford the tuition? Fees may be covered partly or fully through the school''s Zakat fund. Contact us to ask for a scholarship coupon. Conversations are confidential.',
    'success_message', 'Thank you. We have received the application and will contact you soon, in sha Allah.'
  ))
on conflict (key) do nothing;
