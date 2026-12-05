-- ===========================================================================
-- Phase 3a — Billing (spec 8, 9.3, 8.11 as of spec 1.4)
--
-- * Admission fee and admission kit move from the student to each enrollment
--   (charged per new enrollment).
-- * Transport: free with a condition, otherwise a custom monthly fee per
--   student. The global transport fee setting is removed.
-- * Monthly bills (snapshots), bill lines, manual payments with receipts,
--   allocations, refunds, waivers, billing stops and the discount ledger.
--
-- Writes go only through SECURITY DEFINER functions that check the role and
-- write the audit log in the same transaction. Authenticated users can read
-- billing tables (RLS: admins only) and cannot write them directly.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.admission_status as enum ('not_charged', 'due', 'billed', 'waived');
create type public.bill_line_kind as enum ('course', 'admission', 'transport');
create type public.payment_kind as enum ('payment', 'refund');

alter type public.notification_kind add value if not exists 'bills_created';
alter type public.notification_kind add value if not exists 'billing_stopped';
alter type public.notification_kind add value if not exists 'scholarship_ended';
alter type public.notification_kind add value if not exists 'month_waived';
alter type public.notification_kind add value if not exists 'refund';

-- ---------------------------------------------------------------------------
-- Admission fee and kit per enrollment
-- ---------------------------------------------------------------------------
alter table public.enrollments
  add column admission_status public.admission_status not null default 'not_charged',
  add column admission_waived_by uuid references public.profiles (id),
  add column admission_waived_at timestamptz,
  add column admission_waived_reason text check (char_length(admission_waived_reason) <= 500),
  add column books_given_on date,
  add column bag_given_on date,
  -- End scholarship: the discount stops after this month (first of month).
  add column discount_ends_after date
    check (discount_ends_after is null or discount_ends_after = date_trunc('month', discount_ends_after)::date);

comment on column public.enrollments.admission_status is
  'not_charged / due (billed on the next bill) / billed (a bill line exists) / waived.';

-- Move the student-level values to each student's earliest enrollment.
do $$
begin
  perform private.mark_rpc();
  update public.enrollments e set
    admission_status = case when s.admission_fee_due then 'due' else 'not_charged' end::public.admission_status,
    books_given_on = s.books_given_on,
    bag_given_on = s.bag_given_on
  from public.students s
  where e.student_id = s.id
    and e.id = (select e2.id from public.enrollments e2
                where e2.student_id = s.id order by e2.created_at, e2.id limit 1);
end;
$$;

alter table public.students
  drop column admission_fee_due,
  drop column books_given_on,
  drop column bag_given_on;

-- ---------------------------------------------------------------------------
-- Transport fee per student; billing stop
-- ---------------------------------------------------------------------------
alter table public.students
  add column transport_fee integer check (transport_fee between 0 and 10000000),
  add column transport_fee_set_by uuid references public.profiles (id),
  add column transport_fee_set_at timestamptz,
  add column billing_stops_after date
    check (billing_stops_after is null or billing_stops_after = date_trunc('month', billing_stops_after)::date),
  add column billing_stop_reason text check (char_length(billing_stop_reason) <= 500),
  add column billing_stop_by uuid references public.profiles (id),
  add column billing_stop_at timestamptz;

comment on column public.students.transport_fee is
  'Custom monthly transport fee (won) for paid transport. Null = not set yet (flagged; no transport line).';

-- No global transport fee any more: the setting keeps only the free conditions.
update public.settings set value = value - 'monthly_fee' where key = 'transport';
delete from public.course_fee_history where fee_type = 'transport';

-- Billing settings (keep existing values, add the missing keys).
update public.settings
  set value = jsonb_build_object(
    'currency', 'KRW',
    'payment_methods', jsonb_build_array('Cash', 'Bank deposit', 'Bank transfer'),
    'bill_day', 1,
    'unpaid_reminder_days', 7,
    'receipt_prefix', 'DA',
    'family_size_limit', 6
  ) || value
  where key = 'billing';

-- ---------------------------------------------------------------------------
-- Billing tables
-- ---------------------------------------------------------------------------
create table public.monthly_bills (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  bill_month date not null check (bill_month = date_trunc('month', bill_month)::date),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id),
  waived_at timestamptz,
  waived_by uuid references public.profiles (id),
  waived_reason text check (char_length(waived_reason) <= 500),
  constraint monthly_bills_one_per_month unique (student_id, bill_month),
  constraint monthly_bills_waiver check ((waived_at is null) = (waived_reason is null))
);
create index monthly_bills_month_idx on public.monthly_bills (bill_month);

create table public.bill_lines (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.monthly_bills (id) on delete restrict,
  kind public.bill_line_kind not null,
  enrollment_id uuid references public.enrollments (id) on delete restrict,
  course_id uuid references public.courses (id) on delete restrict,
  label text not null check (char_length(label) between 1 and 200),
  standard_amount integer not null check (standard_amount between 0 and 10000000),
  discount_amount integer not null default 0 check (discount_amount >= 0 and discount_amount <= standard_amount),
  discount_source text check (discount_source in ('coupon', 'agreed_fee')),
  discount_fund public.discount_fund,
  coupon_id uuid references public.coupons (id) on delete restrict,
  amount integer not null,
  waived_at timestamptz,
  waived_by uuid references public.profiles (id),
  waived_reason text check (char_length(waived_reason) <= 500),
  created_at timestamptz not null default now(),
  constraint bill_lines_amount check (amount = standard_amount - discount_amount),
  constraint bill_lines_enrollment check ((kind = 'transport') = (enrollment_id is null)),
  constraint bill_lines_course check ((kind = 'course') = (course_id is not null)),
  constraint bill_lines_discount check ((discount_amount > 0) = (discount_source is not null)),
  constraint bill_lines_waiver check (waived_at is null or (kind = 'admission' and waived_reason is not null))
);
create index bill_lines_bill_idx on public.bill_lines (bill_id);
-- A course is billed once per bill (re-enrolling in the same month never bills it twice).
create unique index bill_lines_course_once on public.bill_lines (bill_id, course_id) where kind = 'course';
-- The admission fee is billed once per enrollment, ever.
create unique index bill_lines_admission_once on public.bill_lines (enrollment_id) where kind = 'admission';
create unique index bill_lines_transport_once on public.bill_lines (bill_id) where kind = 'transport';

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  kind public.payment_kind not null default 'payment',
  amount integer not null check (amount <> 0 and amount between -100000000 and 100000000),
  paid_on date not null,
  method text not null check (char_length(method) between 1 and 60),
  reference text check (char_length(reference) <= 200),
  received_by uuid references public.profiles (id),
  note text check (char_length(note) <= 1000),
  student_id uuid references public.students (id) on delete restrict,
  family_id uuid references public.families (id) on delete restrict,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references public.profiles (id),
  void_reason text check (char_length(void_reason) <= 500),
  emailed_at timestamptz,
  email_count integer not null default 0 check (email_count >= 0),
  constraint payments_sign check ((kind = 'payment') = (amount > 0)),
  constraint payments_payer check (num_nonnulls(student_id, family_id) = 1),
  constraint payments_void check ((voided_at is null) = (void_reason is null))
);
create index payments_student_idx on public.payments (student_id);
create index payments_family_idx on public.payments (family_id);
create index payments_paid_on_idx on public.payments (paid_on);

create table public.payment_allocations (
  id bigint generated always as identity primary key,
  payment_id uuid not null references public.payments (id) on delete restrict,
  bill_id uuid not null references public.monthly_bills (id) on delete restrict,
  amount integer not null check (amount <> 0),
  constraint payment_allocations_once unique (payment_id, bill_id)
);
create index payment_allocations_bill_idx on public.payment_allocations (bill_id);

-- One row per discounted course line, written with the line (spec 9.3).
-- Grouped by student, month and fund for the reports. Never recalculated.
create table public.discount_ledger (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students (id) on delete restrict,
  month date not null check (month = date_trunc('month', month)::date),
  enrollment_id uuid not null references public.enrollments (id) on delete restrict,
  bill_line_id uuid not null unique references public.bill_lines (id) on delete restrict,
  course_id uuid not null references public.courses (id) on delete restrict,
  fund public.discount_fund not null,
  reason text not null check (reason in ('coupon', 'agreed_fee')),
  coupon_id uuid references public.coupons (id) on delete restrict,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index discount_ledger_month_idx on public.discount_ledger (month);
create index discount_ledger_student_idx on public.discount_ledger (student_id);
create index discount_ledger_coupon_idx on public.discount_ledger (coupon_id);

-- Gapless receipt numbers per year (the counter row is locked per receipt).
create table public.receipt_counters (
  year integer primary key check (year between 2000 and 2999),
  last_no integer not null check (last_no >= 0)
);

-- ---------------------------------------------------------------------------
-- Immutability: money rows are never deleted; amounts never change
-- ---------------------------------------------------------------------------
create function private.block_money_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception '% rows are never deleted.', tg_table_name using errcode = '42501';
  end if;
  -- UPDATE: only the columns listed in the trigger arguments may change.
  if (to_jsonb(new) - tg_argv) is distinct from (to_jsonb(old) - tg_argv) then
    raise exception 'Only % can change on %.', array_to_string(tg_argv, ', '), tg_table_name using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger monthly_bills_guard before update or delete on public.monthly_bills
  for each row execute function private.block_money_change('waived_at', 'waived_by', 'waived_reason');
create trigger bill_lines_guard before update or delete on public.bill_lines
  for each row execute function private.block_money_change('waived_at', 'waived_by', 'waived_reason');
create trigger payments_guard before update or delete on public.payments
  for each row execute function private.block_money_change(
    'paid_on', 'method', 'reference', 'received_by', 'note',
    'voided_at', 'voided_by', 'void_reason', 'emailed_at', 'email_count');
create trigger payment_allocations_guard before update or delete on public.payment_allocations
  for each row execute function private.block_money_change();
create trigger discount_ledger_guard before update or delete on public.discount_ledger
  for each row execute function private.block_money_change();

create function private.block_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% cannot be truncated.', tg_table_name using errcode = '42501';
end;
$$;
create trigger monthly_bills_no_truncate before truncate on public.monthly_bills
  for each statement execute function private.block_truncate();
create trigger bill_lines_no_truncate before truncate on public.bill_lines
  for each statement execute function private.block_truncate();
create trigger payments_no_truncate before truncate on public.payments
  for each statement execute function private.block_truncate();
create trigger payment_allocations_no_truncate before truncate on public.payment_allocations
  for each statement execute function private.block_truncate();
create trigger discount_ledger_no_truncate before truncate on public.discount_ledger
  for each statement execute function private.block_truncate();

-- ---------------------------------------------------------------------------
-- RLS: admins read; nobody writes directly
-- ---------------------------------------------------------------------------
alter table public.monthly_bills enable row level security;
alter table public.bill_lines enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.discount_ledger enable row level security;
alter table public.receipt_counters enable row level security;

create policy "Admins read bills" on public.monthly_bills
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read bill lines" on public.bill_lines
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read payments" on public.payments
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read payment allocations" on public.payment_allocations
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read the discount ledger" on public.discount_ledger
  for select to authenticated using ((select private.is_admin()));
-- receipt_counters: no policy (only the functions below use it).

revoke all on public.monthly_bills, public.bill_lines, public.payments, public.payment_allocations,
  public.discount_ledger, public.receipt_counters from anon;
revoke insert, update, delete, truncate on public.monthly_bills, public.bill_lines, public.payments,
  public.payment_allocations, public.discount_ledger from authenticated;
revoke all on public.receipt_counters from authenticated;

-- ---------------------------------------------------------------------------
-- Fees
-- ---------------------------------------------------------------------------
-- Fee of one enrollment for a given month: the standard fee of that month,
-- then an agreed fee or a coupon (never both). A discount stops after
-- discount_ends_after (End scholarship).
create function public.enrollment_fee_at(p_enrollment_id uuid, p_month date)
returns table (
  standard_fee integer, discount integer, net integer, source text,
  fund public.discount_fund, coupon_code text, coupon_id uuid
)
language sql
stable
set search_path = ''
as $$
  with e as (
    select en.*,
      coalesce(public.fee_for_month('tuition', en.course_id, p_month), 0) as fee,
      (en.discount_ends_after is not null and date_trunc('month', p_month)::date > en.discount_ends_after) as discount_over
    from public.enrollments en where en.id = p_enrollment_id
  ),
  cp as (
    select c.id, c.kind, c.value, c.fund, c.code
    from public.coupon_redemptions r join public.coupons c on c.id = r.coupon_id
    where r.enrollment_id = p_enrollment_id and r.removed_at is null
    order by r.redeemed_at desc
    limit 1
  ),
  x as (
    select e.course_id, e.fee,
      case when e.discount_over then null else e.agreed_fee end as agreed,
      case when e.discount_over then null else e.agreed_fee_fund end as agreed_fund,
      case when e.discount_over then null else cp.id end as cid,
      cp.kind, cp.value, cp.fund as cfund, cp.code
    from e left join cp on true
  )
  select
    case when x.course_id is null then 0 else x.fee end,
    case
      when x.course_id is null then 0
      when x.agreed is not null then greatest(x.fee - x.agreed, 0)
      when x.cid is not null then private.coupon_discount(x.kind, x.value, x.fee)
      else 0
    end,
    case
      when x.course_id is null then 0
      when x.agreed is not null then x.agreed
      when x.cid is not null then x.fee - private.coupon_discount(x.kind, x.value, x.fee)
      else x.fee
    end,
    case when x.course_id is null then null
         when x.agreed is not null then 'agreed_fee'
         when x.cid is not null then 'coupon' end,
    case when x.course_id is null then null
         when x.agreed is not null then x.agreed_fund
         when x.cid is not null then x.cfund end,
    case when x.cid is not null then x.code end,
    x.cid
  from x;
$$;
revoke all on function public.enrollment_fee_at(uuid, date) from public, anon;
grant execute on function public.enrollment_fee_at(uuid, date) to authenticated, service_role;

-- The current month's fee (used by the lists and the profile).
create or replace function public.enrollment_fee(p_enrollment_id uuid)
returns table (standard_fee integer, discount integer, net integer, source text, fund public.discount_fund, coupon_code text)
language sql
stable
set search_path = ''
as $$
  select f.standard_fee, f.discount, f.net, f.source, f.fund, f.coupon_code
  from public.enrollment_fee_at(p_enrollment_id, private.current_month()) f;
$$;

-- Tuition quote for the public form: the admission fee is always quoted for
-- a new enrollment (the server decides after matching whether it applies).
drop function public.quote_enrollment(uuid, text, boolean);
create function public.quote_enrollment(p_course_id uuid, p_coupon_code text)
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
  v_admission := coalesce(public.fee_for_month('admission', null, v_month), 0);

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
revoke all on function public.quote_enrollment(uuid, text) from public, anon;
grant execute on function public.quote_enrollment(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Changed Phase 1/2 functions (admission per enrollment, no global transport
-- fee, a new discount cancels a scheduled scholarship end)
-- ---------------------------------------------------------------------------
-- Admission is no longer stored on the student.
create or replace function private.insert_student(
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
    existing_student, status, created_via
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
    p_status,
    p_via
  ) returning * into v_row;
  return v_row;
end;
$$;

-- The caller decides the admission fee: p ->> 'admission' = 'due'.
create or replace function private.insert_enrollment(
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
    teacher_pref, start_month, created_via, admission_status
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
    p_via,
    case when private.jtext(p, 'admission') = 'due' then 'due' else 'not_charged' end::public.admission_status
  ) returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.submit_enrollment(p jsonb, p_coupon_code text)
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

  v_quote := public.quote_enrollment(v_course_id, v_code);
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
    -- Says already a student but no record matched: charge the admission
    -- fee and ask an admin to check it (they can untick it before billing).
    if v_existing then
      v_review := true;
      v_review_reason := concat_ws('; ', v_review_reason, 'Says already a student: check the admission fee');
    end if;
    v_student := private.insert_student(p, 'website',
      case when v_review then 'pending_review' else 'pending' end::public.student_status, v_existing);
    update public.students set review_reason = v_review_reason where id = v_student.id returning * into v_student;
    v_enrollment := private.insert_enrollment(p || '{"admission": "due"}'::jsonb, v_student.id, 'website', null);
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
        -- The admission fee is charged on the re-enrollment (spec 8.11).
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
          admission_status = 'due',
          end_month = null
        where id = v_same.id returning * into v_enrollment;
      else
        -- Started before: keep it as history and open a new enrollment.
        v_enrollment := private.insert_enrollment(p || '{"admission": "due"}'::jsonb, v_student.id, 'website', null);
      end if;
      if v_code is not null then
        v_redemption := private.redeem_coupon(v_code, v_enrollment, 'form', (p ->> 'zakat_declared')::boolean);
      end if;

      v_outcome := 'reenrolled';
      perform private.notify('reenrollment',
        'Re-enrollment: ' || v_name || ' — ' || v_course_name || coalesce(' · ' || v_track_name, ''),
        'A returning student applied again for the same course. Marked Pending review; the admission fee is charged again.',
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
          -- The admission fee is charged on the new enrollment (spec 8.11).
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

      v_enrollment := private.insert_enrollment(p || '{"admission": "due"}'::jsonb, v_student.id, 'website', null);
      if v_code is not null then
        v_redemption := private.redeem_coupon(v_code, v_enrollment, 'form', (p ->> 'zakat_declared')::boolean);
      end if;
      v_outcome := 'second_course';

      if jsonb_array_length(v_others) > 0 then
        perform private.notify('second_course',
          v_name || ' enrolled in ' || v_course_name || '. Close the previous course '
            || (select string_agg(x ->> 'course', ', ') from jsonb_array_elements(v_others) x) || '?',
          'The previous course keeps billing until an admin chooses Close or Keep both. The admission fee is charged for the new course.',
          v_student.id, v_enrollment.id,
          jsonb_build_object('outcome', v_outcome, 'previous', v_others, 'new_course', v_course_name),
          'open');
      else
        perform private.notify('reenrollment',
          'Re-enrollment: ' || v_name || ' — ' || v_course_name || coalesce(' · ' || v_track_name, ''),
          'A returning student applied for a new course. The admission fee is charged for it.',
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
    'admission_fee_due', v_enrollment.admission_status = 'due',
    'coupon_applied', v_redemption.id is not null
  );
end;
$$;

create or replace function public.admin_add_student(p jsonb)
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
  v_enrollment := private.insert_enrollment(
    p || jsonb_build_object('admission', case when coalesce((p ->> 'charge_admission')::boolean, not v_existing)
                                         then 'due' else 'not_charged' end),
    v_student.id, 'admin',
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
      'agreed_fee_fund', v_enrollment.agreed_fee_fund, 'admission', v_enrollment.admission_status), v_agreed);
  return v_student;
end;
$$;

create or replace function public.import_students(p_rows jsonb)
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
      v_row || jsonb_build_object('classes_per_week', coalesce((v_row ->> 'classes_per_week')::integer, 1),
        'admission', case when coalesce((v_row ->> 'charge_admission')::boolean, false) then 'due' else 'not_charged' end),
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

create or replace function public.set_existing_student(p_id uuid, p_existing boolean)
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
  update public.students set existing_student = p_existing
  where id = p_id returning * into v_new;
  perform private.audit('student.existing_change', p_id,
    jsonb_build_object('existing_student', p_existing));
  return v_new;
end;
$$;

create or replace function public.add_enrollment(p_student_id uuid, p jsonb, p_start boolean)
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
  v_row := private.insert_enrollment(
    p || jsonb_build_object('admission', case when coalesce((p ->> 'charge_admission')::boolean, true)
                                         then 'due' else 'not_charged' end),
    p_student_id, 'admin',
    case when coalesce(p_start, false) then private.current_month() end);
  perform private.audit('enrollment.add', p_student_id,
    jsonb_build_object('enrollment_id', v_row.id, 'course_id', v_course, 'track_id', v_row.track_id,
                       'start_month', v_row.start_month, 'admission', v_row.admission_status));
  return v_row;
end;
$$;

create or replace function public.set_agreed_fee(p_enrollment_id uuid, p_amount integer, p_fund public.discount_fund)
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
    discount_ends_after = null,
    agreed_fee = p_amount,
    agreed_fee_fund = case when p_amount is null then 'not_set' else coalesce(p_fund, 'not_set') end
  where id = p_enrollment_id returning * into v_new;
  perform private.audit('enrollment.agreed_fee', v_old.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'from', v_old.agreed_fee, 'to', p_amount,
                       'fund', v_new.agreed_fee_fund, 'fund_was', v_old.agreed_fee_fund), p_amount);
  return v_new;
end;
$$;

create or replace function public.apply_coupon(p_enrollment_id uuid, p_code text)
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
  update public.enrollments set discount_ends_after = null where id = p_enrollment_id;
  perform private.audit('coupon.apply', v_enrollment.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'code', private.normalize_code(p_code)),
    v_row.discount_amount);
  return v_row;
end;
$$;

-- Transport fees are per student now.
create or replace function public.change_fee(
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
    raise exception 'Transport fees are set per student on the profile, not in Settings.' using errcode = '22023';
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

-- Admission kit per enrollment.
drop function public.set_admission_kit(uuid, date, date);
create function public.set_admission_kit(p_enrollment_id uuid, p_books_given_on date, p_bag_given_on date)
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
  if p_books_given_on > private.seoul_today() or p_bag_given_on > private.seoul_today() then
    raise exception 'The date cannot be in the future.' using errcode = '22023';
  end if;
  update public.enrollments set books_given_on = p_books_given_on, bag_given_on = p_bag_given_on
  where id = p_enrollment_id returning * into v_new;
  if v_old.books_given_on is distinct from p_books_given_on or v_old.bag_given_on is distinct from p_bag_given_on then
    perform private.audit('enrollment.admission_kit', v_old.student_id,
      jsonb_build_object('enrollment_id', p_enrollment_id,
        'books_given_on', p_books_given_on, 'bag_given_on', p_bag_given_on,
        'was', jsonb_build_object('books_given_on', v_old.books_given_on, 'bag_given_on', v_old.bag_given_on)));
  end if;
  return v_new;
end;
$$;
revoke all on function public.set_admission_kit(uuid, date, date) from public, anon;
grant execute on function public.set_admission_kit(uuid, date, date) to authenticated;

-- Charge or not charge the admission fee of an enrollment (until it is billed).
create function public.set_admission_charge(p_enrollment_id uuid, p_charge boolean)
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
  if v_old.admission_status not in ('not_charged', 'due') then
    raise exception 'The admission fee of this course was already billed or waived.' using errcode = '22023';
  end if;
  if (v_old.admission_status = 'due') = coalesce(p_charge, false) then
    return v_old;
  end if;
  update public.enrollments
    set admission_status = case when p_charge then 'due' else 'not_charged' end::public.admission_status
  where id = p_enrollment_id returning * into v_new;
  perform private.audit('admission.charge_change', v_old.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'charge', p_charge));
  return v_new;
end;
$$;
revoke all on function public.set_admission_charge(uuid, boolean) from public, anon;
grant execute on function public.set_admission_charge(uuid, boolean) to authenticated;

-- Transport: free with a condition, or a custom monthly fee (null = not set).
drop function public.set_transport(uuid, boolean, text, boolean, text, text);
create function public.set_transport(
  p_id uuid,
  p_uses boolean,
  p_pickup_note text,
  p_free boolean,
  p_condition text,
  p_fee integer,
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
  v_uses boolean := coalesce(p_uses, false);
  v_free boolean := coalesce(p_uses, false) and coalesce(p_free, false);
  v_fee integer := case when coalesce(p_uses, false) and not coalesce(p_free, false) then p_fee end;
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
  if v_fee is not null and (v_fee < 0 or v_fee > 10000000) then
    raise exception 'The transport fee must be a whole number of won between 0 and 10,000,000.' using errcode = '22023';
  end if;
  if v_uses and v_old.address is null then
    raise exception 'Add the student''s address before turning on school transport.' using errcode = '22023';
  end if;

  update public.students set
    uses_transport = v_uses,
    pickup_note = case when v_uses then nullif(btrim(p_pickup_note), '') end,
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
      when v_free then v_old.free_transport_at end,
    transport_fee = v_fee,
    transport_fee_set_by = case
      when v_fee is distinct from v_old.transport_fee then (select auth.uid()) else v_old.transport_fee_set_by end,
    transport_fee_set_at = case
      when v_fee is distinct from v_old.transport_fee then now() else v_old.transport_fee_set_at end
  where id = p_id returning * into v_new;

  perform private.audit('student.transport', p_id,
    jsonb_build_object('uses_transport', v_new.uses_transport, 'free_transport', v_new.free_transport,
      'condition', v_new.free_transport_condition, 'transport_fee', v_new.transport_fee,
      'pickup_note', v_new.pickup_note,
      'was', jsonb_build_object('uses_transport', v_old.uses_transport, 'free_transport', v_old.free_transport,
                                'condition', v_old.free_transport_condition, 'transport_fee', v_old.transport_fee)),
    v_new.transport_fee, p_note);
  return v_new;
end;
$$;
revoke all on function public.set_transport(uuid, boolean, text, boolean, text, integer, text) from public, anon;
grant execute on function public.set_transport(uuid, boolean, text, boolean, text, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Settings → Billing
-- ---------------------------------------------------------------------------
create function private.billing_setting(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.value -> p_key from public.settings s where s.key = 'billing';
$$;

create function private.bill_day()
returns integer
language sql
stable
set search_path = ''
as $$
  select least(greatest(coalesce((private.billing_setting('bill_day') #>> '{}')::integer, 1), 1), 28);
$$;

-- May bills for the current month be created now? From the bill day on, or
-- as soon as an admin has created this month's bills early.
create function private.bills_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select extract(day from private.seoul_today())::integer >= private.bill_day()
      or exists (select 1 from public.monthly_bills b where b.bill_month = private.current_month());
$$;

create function private.payment_method_ok(p_method text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_method is not null and exists (
    select 1 from jsonb_array_elements_text(coalesce(private.billing_setting('payment_methods'), '[]'::jsonb)) m
    where m = p_method
  );
$$;

create function public.update_billing_settings(p jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_day integer := (p ->> 'bill_day')::integer;
  v_reminder integer := (p ->> 'unpaid_reminder_days')::integer;
  v_prefix text := upper(btrim(coalesce(p ->> 'receipt_prefix', '')));
  v_family integer := (p ->> 'family_size_limit')::integer;
  v_methods jsonb := p -> 'payment_methods';
  v_conditions jsonb := p -> 'free_conditions';
  v_old_billing jsonb;
  v_old_transport jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change billing settings.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if v_day is null or v_day not between 1 and 28 then
    raise exception 'The bill day must be between 1 and 28.' using errcode = '22023';
  end if;
  if v_reminder is null or v_reminder not between 1 and 60 then
    raise exception 'Unpaid reminder days must be between 1 and 60.' using errcode = '22023';
  end if;
  if v_prefix !~ '^[A-Z0-9]{1,6}$' then
    raise exception 'The receipt prefix must be 1 to 6 letters or digits.' using errcode = '22023';
  end if;
  if v_family is null or v_family not between 2 and 12 then
    raise exception 'The family size limit must be between 2 and 12.' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(v_methods), '') <> 'array' then
    raise exception 'Give 1 to 10 different payment methods (up to 40 characters each).' using errcode = '22023';
  end if;
  if jsonb_array_length(v_methods) not between 1 and 10
     or exists (select 1 from jsonb_array_elements(v_methods) m
                where jsonb_typeof(m) <> 'string' or char_length(btrim(m #>> '{}')) not between 1 and 40)
     or (select count(distinct lower(btrim(m))) from jsonb_array_elements_text(v_methods) m) <> jsonb_array_length(v_methods) then
    raise exception 'Give 1 to 10 different payment methods (up to 40 characters each).' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(v_conditions), '') <> 'array' then
    raise exception 'Give up to 20 different free-transport conditions (up to 80 characters each).' using errcode = '22023';
  end if;
  if jsonb_array_length(v_conditions) > 20
     or exists (select 1 from jsonb_array_elements(v_conditions) c
                where jsonb_typeof(c) <> 'string' or char_length(btrim(c #>> '{}')) not between 1 and 80)
     or (select count(distinct lower(btrim(c))) from jsonb_array_elements_text(v_conditions) c) <> jsonb_array_length(v_conditions) then
    raise exception 'Give up to 20 different free-transport conditions (up to 80 characters each).' using errcode = '22023';
  end if;

  select value into v_old_billing from public.settings where key = 'billing' for update;
  select value into v_old_transport from public.settings where key = 'transport' for update;

  update public.settings set
    value = value || jsonb_build_object(
      'bill_day', v_day,
      'unpaid_reminder_days', v_reminder,
      'receipt_prefix', v_prefix,
      'family_size_limit', v_family,
      'payment_methods', (select jsonb_agg(btrim(m)) from jsonb_array_elements_text(v_methods) m)),
    updated_by = (select auth.uid())
  where key = 'billing';
  update public.settings set
    value = value || jsonb_build_object('free_conditions',
      coalesce((select jsonb_agg(btrim(c)) from jsonb_array_elements_text(v_conditions) c), '[]'::jsonb)),
    updated_by = (select auth.uid())
  where key = 'transport';

  perform private.audit('settings.billing_update', null,
    jsonb_build_object('was', jsonb_build_object('billing', v_old_billing, 'free_conditions', v_old_transport -> 'free_conditions'),
                       'now', p - 'reason'),
    null, null, 'setting', 'billing');
end;
$$;
revoke all on function public.update_billing_settings(jsonb) from public, anon;
grant execute on function public.update_billing_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Bills
-- ---------------------------------------------------------------------------
-- Bill one student for one month. Creates the bill if needed and adds only
-- the missing lines; existing lines are never touched (snapshots). Running
-- it again is a no-op. Returns {bill_id, created, lines, amount}.
create function private.bill_student(p_student_id uuid, p_month date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_student public.students;
  v_bill public.monthly_bills;
  v_created boolean := false;
  v_lines integer := 0;
  v_amount integer := 0;
  v_en record;
  v_fee record;
  v_line public.bill_lines;
  v_admission integer;
  v_none constant jsonb := jsonb_build_object('bill_id', null, 'created', false, 'lines', 0, 'amount', 0);
begin
  perform private.mark_rpc();
  select * into v_student from public.students where id = p_student_id for update;
  if not found or v_student.archived_at is not null or v_student.status not in ('enrolled', 'left')
     or (v_student.billing_stops_after is not null and v_month > v_student.billing_stops_after) then
    return v_none;
  end if;
  if not exists (
    select 1 from public.enrollments e
    where e.student_id = p_student_id and e.course_id is not null and e.start_month is not null
      and e.start_month <= v_month and (e.end_month is null or e.end_month >= v_month)
  ) then
    return v_none;
  end if;

  insert into public.monthly_bills (student_id, bill_month, created_by)
  values (p_student_id, v_month, (select auth.uid()))
  on conflict (student_id, bill_month) do nothing
  returning * into v_bill;
  if v_bill.id is null then
    select * into v_bill from public.monthly_bills b
      where b.student_id = p_student_id and b.bill_month = v_month for update;
  else
    v_created := true;
  end if;
  if v_bill.waived_at is not null then
    return jsonb_build_object('bill_id', v_bill.id, 'created', false, 'lines', 0, 'amount', 0);
  end if;

  for v_en in
    select e.*, c.name as course_name, t.name as track_name
    from public.enrollments e
    join public.courses c on c.id = e.course_id
    left join public.tracks t on t.id = e.track_id
    where e.student_id = p_student_id and e.start_month is not null
      and e.start_month <= v_month and (e.end_month is null or e.end_month >= v_month)
    order by c.sort_order, e.created_at
    for update of e
  loop
    -- Course line: once per course per month.
    if not exists (select 1 from public.bill_lines l
                   where l.bill_id = v_bill.id and l.kind = 'course' and l.course_id = v_en.course_id) then
      select * into v_fee from public.enrollment_fee_at(v_en.id, v_month);
      insert into public.bill_lines (bill_id, kind, enrollment_id, course_id, label,
        standard_amount, discount_amount, discount_source, discount_fund, coupon_id, amount)
      values (v_bill.id, 'course', v_en.id, v_en.course_id,
        v_en.course_name || coalesce(' · ' || v_en.track_name, ''),
        v_fee.net + v_fee.discount, v_fee.discount,
        case when v_fee.discount > 0 then v_fee.source end,
        case when v_fee.discount > 0 then coalesce(v_fee.fund, 'not_set') end,
        case when v_fee.discount > 0 then v_fee.coupon_id end,
        v_fee.net)
      returning * into v_line;
      v_lines := v_lines + 1;
      v_amount := v_amount + v_line.amount;
      if v_fee.discount > 0 then
        insert into public.discount_ledger
          (student_id, month, enrollment_id, bill_line_id, course_id, fund, reason, coupon_id, amount)
        values (p_student_id, v_month, v_en.id, v_line.id, v_en.course_id,
          coalesce(v_fee.fund, 'not_set'), v_fee.source, v_fee.coupon_id, v_fee.discount);
      end if;
    end if;

    -- Admission line: once per enrollment, on its first bill.
    if v_en.admission_status = 'due' then
      v_admission := coalesce(public.fee_for_month('admission', null, v_month), 0);
      insert into public.bill_lines (bill_id, kind, enrollment_id, label, standard_amount, amount)
      values (v_bill.id, 'admission', v_en.id, 'Admission fee · ' || v_en.course_name, v_admission, v_admission)
      on conflict do nothing
      returning * into v_line;
      update public.enrollments set admission_status = 'billed' where id = v_en.id;
      if v_line.id is not null then
        v_lines := v_lines + 1;
        v_amount := v_amount + v_admission;
      end if;
    end if;
  end loop;

  -- Transport line: only when the bill is created (a fee change applies
  -- from the next bill), for paid transport with a fee set.
  if v_created and v_student.uses_transport and not v_student.free_transport
     and coalesce(v_student.transport_fee, 0) > 0 then
    insert into public.bill_lines (bill_id, kind, label, standard_amount, amount)
    values (v_bill.id, 'transport', 'School transport', v_student.transport_fee, v_student.transport_fee);
    v_lines := v_lines + 1;
    v_amount := v_amount + v_student.transport_fee;
  end if;

  if v_lines > 0 then
    perform private.audit(case when v_created then 'bill.create' else 'bill.add_lines' end, p_student_id,
      jsonb_build_object('bill_id', v_bill.id, 'month', v_month, 'lines', v_lines), v_amount);
  end if;
  return jsonb_build_object('bill_id', v_bill.id, 'created', v_created, 'lines', v_lines, 'amount', v_amount);
end;
$$;

-- When an enrollment starts in the current month (status Enrolled, Start
-- course, Add Student, import) and this month's bills are open, bill the
-- student at commit, after any agreed fee or coupon was set.
create function private.bill_started_enrollment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.course_id is not null and new.start_month is not null
     and new.start_month <= private.current_month()
     and (new.end_month is null or new.end_month >= private.current_month())
     and private.bills_open() then
    perform private.bill_student(new.student_id, private.current_month());
  end if;
  return null;
end;
$$;
create constraint trigger enrollments_bill_on_start
  after insert or update of start_month, end_month, course_id on public.enrollments
  deferrable initially deferred
  for each row execute function private.bill_started_enrollment();

-- Scholarships that ended last month: remove the coupon / agreed fee now.
-- (Billing already ignores them after discount_ends_after; this tidies the
-- profile and the coupon list.)
create function private.finish_ended_scholarships()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_en public.enrollments;
  v_count integer := 0;
begin
  for v_en in
    select * from public.enrollments e
    where e.discount_ends_after is not null and e.discount_ends_after < private.current_month()
    for update
  loop
    update public.coupon_redemptions set removed_at = now()
      where enrollment_id = v_en.id and removed_at is null;
    update public.enrollments set agreed_fee = null, agreed_fee_fund = 'not_set', discount_ends_after = null
      where id = v_en.id;
    perform private.audit('scholarship.finish', v_en.student_id,
      jsonb_build_object('enrollment_id', v_en.id, 'ended_after', v_en.discount_ends_after));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- The monthly bill job (cron daily; "Create this month's bills" button).
-- p_force: an admin creates the bills before the bill day.
create function public.generate_monthly_bills(p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_month date := private.current_month();
  v_s record;
  v_r jsonb;
  v_created integer := 0;
  v_updated integer := 0;
  v_lines integer := 0;
  v_amount integer := 0;
  v_finished integer;
  v_needs_course integer;
  v_stopped integer;
  v_transport integer;
begin
  if (select auth.role()) <> 'service_role' then
    perform private.require_admin();
  end if;
  perform private.mark_rpc();
  -- One run at a time.
  perform pg_advisory_xact_lock(hashtext('kda.generate_monthly_bills'));

  v_finished := private.finish_ended_scholarships();

  if not coalesce(p_force, false) and not private.bills_open() then
    return jsonb_build_object('month', v_month, 'ran', false, 'bill_day', private.bill_day(),
                              'scholarships_finished', v_finished);
  end if;

  for v_s in
    select distinct e.student_id
    from public.enrollments e join public.students s on s.id = e.student_id
    where e.course_id is not null and e.start_month is not null
      and e.start_month <= v_month and (e.end_month is null or e.end_month >= v_month)
      and s.archived_at is null and s.status in ('enrolled', 'left')
      and (s.billing_stops_after is null or s.billing_stops_after >= v_month)
  loop
    v_r := private.bill_student(v_s.student_id, v_month);
    if (v_r ->> 'created')::boolean then
      v_created := v_created + 1;
    elsif (v_r ->> 'lines')::integer > 0 then
      v_updated := v_updated + 1;
    end if;
    v_lines := v_lines + (v_r ->> 'lines')::integer;
    v_amount := v_amount + (v_r ->> 'amount')::integer;
  end loop;

  select count(distinct s.id) into v_needs_course
    from public.students s join public.enrollments e on e.student_id = s.id
    where s.archived_at is null and s.status = 'enrolled' and e.course_id is null
      and private.enrollment_is_open(e.start_month, e.end_month);
  select count(*) into v_stopped from public.students s
    where s.archived_at is null and s.billing_stops_after is not null and s.billing_stops_after < v_month;
  select count(*) into v_transport from public.students s
    where s.archived_at is null and s.status = 'enrolled' and s.uses_transport and not s.free_transport
      and s.transport_fee is null;

  perform private.audit('billing.run', null,
    jsonb_build_object('month', v_month, 'bills_created', v_created, 'bills_updated', v_updated,
      'lines', v_lines, 'needs_course', v_needs_course, 'stopped', v_stopped,
      'transport_fee_not_set', v_transport, 'forced', coalesce(p_force, false),
      'by', case when (select auth.role()) = 'service_role' then 'job' else 'admin' end),
    v_amount, null, 'billing', to_char(v_month, 'YYYY-MM'));
  if v_created > 0 then
    perform private.notify('bills_created',
      v_created || ' bill(s) created for ' || to_char(v_month, 'YYYY-MM'),
      concat_ws(' ',
        case when v_needs_course > 0 then v_needs_course || ' enrolled student(s) still need a course.' end,
        case when v_transport > 0 then v_transport || ' student(s) on paid transport have no fee set.' end),
      null, null,
      jsonb_build_object('month', v_month, 'bills_created', v_created, 'amount', v_amount));
  end if;

  return jsonb_build_object('month', v_month, 'ran', true, 'bills_created', v_created,
    'bills_updated', v_updated, 'lines', v_lines, 'amount', v_amount,
    'needs_course', v_needs_course, 'stopped', v_stopped, 'transport_fee_not_set', v_transport,
    'scholarships_finished', v_finished);
end;
$$;
revoke all on function public.generate_monthly_bills(boolean) from public, anon;
grant execute on function public.generate_monthly_bills(boolean) to authenticated, service_role;

-- Billed at least once? (rule 9: billed students are archived, never deleted)
create or replace function private.student_was_billed(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.monthly_bills b where b.student_id = p_student_id)
      or exists (select 1 from public.discount_ledger d where d.student_id = p_student_id);
$$;

-- ---------------------------------------------------------------------------
-- Views (security_invoker: the caller's RLS applies)
-- ---------------------------------------------------------------------------
create view public.bill_summary
with (security_invoker = true)
as
select
  b.id,
  b.student_id,
  b.bill_month,
  b.created_at,
  b.waived_at,
  b.waived_by,
  b.waived_reason,
  coalesce(l.gross, 0) as gross,
  coalesce(l.discount, 0) as discount,
  coalesce(l.charges, 0) as charges,
  coalesce(p.paid, 0) as paid,
  case when b.waived_at is not null then 0 else coalesce(l.charges, 0) - coalesce(p.paid, 0) end as balance,
  case
    when b.waived_at is not null then 'waived'
    when coalesce(l.charges, 0) = 0 then 'scholarship'
    when coalesce(p.paid, 0) >= coalesce(l.charges, 0) then 'paid'
    when coalesce(p.paid, 0) > 0 then 'partly_paid'
    else 'unpaid'
  end as status,
  coalesce(l.line_count, 0) as line_count
from public.monthly_bills b
left join lateral (
  select
    sum(x.standard_amount)::integer as gross,
    sum(x.discount_amount)::integer as discount,
    sum(case when x.waived_at is null then x.amount else 0 end)::integer as charges,
    count(*)::integer as line_count
  from public.bill_lines x where x.bill_id = b.id
) l on true
left join lateral (
  select sum(a.amount)::integer as paid
  from public.payment_allocations a join public.payments pm on pm.id = a.payment_id
  where a.bill_id = b.id and pm.voided_at is null
) p on true;

create view public.payment_list
with (security_invoker = true)
as
select
  pm.id,
  pm.receipt_no,
  pm.kind,
  pm.amount,
  pm.paid_on,
  pm.method,
  pm.reference,
  pm.note,
  pm.received_by,
  rb.full_name as received_by_name,
  pm.student_id,
  pm.family_id,
  coalesce(s.first_name || ' ' || s.last_name, f.name) as payer_name,
  s.student_no,
  pm.created_at,
  pm.voided_at,
  pm.void_reason,
  pm.emailed_at,
  pm.email_count,
  coalesce(a.months, '{}') as months,
  lower(concat_ws(' ', pm.receipt_no, s.first_name, s.last_name, s.first_name || s.last_name, f.name,
    s.student_no::text, pm.reference)) as search_text
from public.payments pm
left join public.students s on s.id = pm.student_id
left join public.families f on f.id = pm.family_id
left join public.profiles rb on rb.id = pm.received_by
left join lateral (
  select array_agg(distinct to_char(b.bill_month, 'YYYY-MM') order by to_char(b.bill_month, 'YYYY-MM')) as months
  from public.payment_allocations x join public.monthly_bills b on b.id = x.bill_id
  where x.payment_id = pm.id
) a on true;

-- One row per student for the Student Billing list (spec 8.9).
create view public.student_billing
with (security_invoker = true)
as
select
  s.id,
  s.student_no,
  s.first_name || ' ' || s.last_name as full_name,
  s.guardian_name,
  s.email,
  s.phone,
  s.status,
  s.archived_at,
  s.family_id,
  fam.name as family_name,
  s.uses_transport,
  s.free_transport,
  s.transport_fee,
  s.billing_stops_after,
  e.courses_label,
  coalesce(e.course_ids, '{}') as course_ids,
  coalesce(e.billable, false) as on_billing,
  coalesce(e.needs_course, false) as needs_course,
  coalesce(e.standard, 0)
    + case when s.uses_transport and not s.free_transport then coalesce(s.transport_fee, 0) else 0 end as monthly_gross,
  coalesce(e.discount, 0) as monthly_discount,
  coalesce(e.net, 0)
    + case when s.uses_transport and not s.free_transport then coalesce(s.transport_fee, 0) else 0 end as monthly_fee,
  cur.id as bill_id,
  coalesce(cur.charges, 0) as due_this_month,
  coalesce(cur.paid, 0) as paid_this_month,
  coalesce(cur.balance, 0) as balance_this_month,
  cur.status as bill_status,
  coalesce(arr.owed, 0) as owed_earlier,
  coalesce(arr.months, 0) as owed_months,
  lp.last_paid_on,
  (s.status = 'enrolled' and s.uses_transport and not s.free_transport and s.transport_fee is null) as transport_fee_not_set,
  (s.billing_stops_after is not null and s.billing_stops_after < private.current_month()) as stopped,
  (coalesce(e.billable, false) and coalesce(e.net, 0) = 0 and coalesce(e.standard, 0) > 0) as scholarship,
  lower(concat_ws(' ', s.first_name, s.last_name, s.first_name || s.last_name, s.guardian_name, s.email,
    regexp_replace(s.phone, '\D', '', 'g'), s.student_no::text, fam.name)) as search_text
from public.students s
left join public.families fam on fam.id = s.family_id
left join lateral (
  select
    string_agg(coalesce(c.name, 'Needs course') || coalesce(' · ' || t.name, ''), ', '
               order by c.sort_order nulls last, t.sort_order) as courses_label,
    array_agg(en.course_id) filter (where en.course_id is not null) as course_ids,
    bool_or(en.course_id is not null and en.start_month is not null and en.start_month <= private.current_month()) as billable,
    bool_or(en.course_id is null) as needs_course,
    sum(f.net + f.discount) filter (where en.start_month is not null)::integer as standard,
    sum(f.discount) filter (where en.start_month is not null)::integer as discount,
    sum(f.net) filter (where en.start_month is not null)::integer as net
  from public.enrollments en
  left join public.courses c on c.id = en.course_id
  left join public.tracks t on t.id = en.track_id
  left join lateral public.enrollment_fee(en.id) f on true
  where en.student_id = s.id and private.enrollment_is_open(en.start_month, en.end_month)
) e on true
left join public.bill_summary cur on cur.student_id = s.id and cur.bill_month = private.current_month()
left join lateral (
  select sum(bs.balance)::integer as owed, count(*)::integer as months
  from public.bill_summary bs
  where bs.student_id = s.id and bs.bill_month < private.current_month() and bs.balance > 0
) arr on true
left join lateral (
  select max(pm.paid_on) as last_paid_on
  from public.payments pm
  join public.payment_allocations a on a.payment_id = pm.id
  join public.monthly_bills b on b.id = a.bill_id
  where b.student_id = s.id and pm.kind = 'payment' and pm.voided_at is null
) lp on true;

revoke all on public.bill_summary, public.payment_list, public.student_billing from anon;
grant select on public.bill_summary, public.payment_list, public.student_billing to authenticated;

-- ---------------------------------------------------------------------------
-- Payments and receipts (spec 8.3, 8.7, 8.8)
-- ---------------------------------------------------------------------------
create function private.next_receipt_no()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_year integer := extract(year from private.seoul_today())::integer;
  v_no integer;
  v_prefix text := coalesce(nullif(private.billing_setting('receipt_prefix') #>> '{}', ''), 'DA');
begin
  insert into public.receipt_counters (year, last_no) values (v_year, 1)
  on conflict (year) do update set last_no = public.receipt_counters.last_no + 1
  returning last_no into v_no;
  return v_prefix || '-' || v_year || '-' || lpad(v_no::text, 5, '0');
end;
$$;

create function private.check_payment_fields(p_paid_on date, p_method text, p_received_by uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_paid_on is null or p_paid_on > private.seoul_today() or p_paid_on < private.seoul_today() - 400 then
    raise exception 'The payment date must be today or in the past year.' using errcode = '22023';
  end if;
  if not private.payment_method_ok(p_method) then
    raise exception 'Choose a payment method from the list.' using errcode = '22023';
  end if;
  if p_received_by is not null and not exists (
    select 1 from public.profiles pr where pr.id = p_received_by and pr.status = 'active'
  ) then
    raise exception 'Choose who received the payment.' using errcode = '22023';
  end if;
end;
$$;

-- Record a payment for a student (or, in Phase 3b, a family) over one or
-- several unpaid months. The amount is split oldest month first.
create function public.record_payment(
  p_student_id uuid,
  p_family_id uuid,
  p_bill_ids uuid[],
  p_amount integer,
  p_paid_on date,
  p_method text,
  p_reference text,
  p_received_by uuid,
  p_note text
)
returns public.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_balance integer;
  v_left integer;
  v_take integer;
  v_payment public.payments;
  v_b record;
  v_months text[];
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if num_nonnulls(p_student_id, p_family_id) <> 1 then
    raise exception 'Choose a student or a family.' using errcode = '22023';
  end if;
  if p_bill_ids is null or cardinality(p_bill_ids) = 0 then
    raise exception 'Choose at least one month to pay.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000 then
    raise exception 'Enter an amount above ₩0.' using errcode = '22023';
  end if;
  perform private.check_payment_fields(p_paid_on, p_method, p_received_by);

  perform 1 from public.monthly_bills b where b.id = any (p_bill_ids) for update;
  if exists (
    select 1 from unnest(p_bill_ids) as x(id)
    left join public.monthly_bills b on b.id = x.id
    left join public.students s on s.id = b.student_id
    where b.id is null
       or (p_student_id is not null and b.student_id <> p_student_id)
       or (p_family_id is not null and s.family_id is distinct from p_family_id)
  ) then
    raise exception 'One of the chosen months does not belong to this payer.' using errcode = '22023';
  end if;

  select coalesce(sum(bs.balance), 0)::integer into v_balance
    from public.bill_summary bs where bs.id = any (p_bill_ids) and bs.balance > 0;
  if v_balance <= 0 then
    raise exception 'The chosen months are already paid.' using errcode = '22023';
  end if;
  if p_amount > v_balance then
    raise exception 'The amount is more than the balance of the chosen months (₩%).',
      to_char(v_balance, 'FM999,999,999') using errcode = '22023';
  end if;

  insert into public.payments (receipt_no, kind, amount, paid_on, method, reference, received_by, note,
                               student_id, family_id, created_by)
  values (private.next_receipt_no(), 'payment', p_amount, p_paid_on, p_method,
          nullif(btrim(p_reference), ''), coalesce(p_received_by, (select auth.uid())), nullif(btrim(p_note), ''),
          p_student_id, p_family_id, (select auth.uid()))
  returning * into v_payment;

  v_left := p_amount;
  for v_b in
    select bs.id, bs.balance, bs.bill_month
    from public.bill_summary bs join public.students s on s.id = bs.student_id
    where bs.id = any (p_bill_ids) and bs.balance > 0
    order by bs.bill_month, s.student_no
  loop
    exit when v_left = 0;
    v_take := least(v_left, v_b.balance);
    insert into public.payment_allocations (payment_id, bill_id, amount) values (v_payment.id, v_b.id, v_take);
    v_months := v_months || to_char(v_b.bill_month, 'YYYY-MM');
    v_left := v_left - v_take;
  end loop;

  perform private.audit('payment.record', p_student_id,
    jsonb_build_object('payment_id', v_payment.id, 'receipt_no', v_payment.receipt_no, 'method', p_method,
                       'paid_on', p_paid_on, 'months', to_jsonb(v_months), 'family_id', p_family_id),
    p_amount, null,
    case when p_family_id is not null then 'family' else 'student' end,
    coalesce(p_family_id, p_student_id)::text);
  return v_payment;
end;
$$;
revoke all on function public.record_payment(uuid, uuid, uuid[], integer, date, text, text, uuid, text) from public, anon;
grant execute on function public.record_payment(uuid, uuid, uuid[], integer, date, text, text, uuid, text) to authenticated;

-- Super Admin: correct the details of a payment (not the amount: void and
-- record again for that).
create function public.edit_payment(
  p_id uuid,
  p_paid_on date,
  p_method text,
  p_reference text,
  p_received_by uuid,
  p_note text,
  p_reason text
)
returns public.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.payments;
  v_new public.payments;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can edit a payment.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  select * into v_old from public.payments where id = p_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_old.voided_at is not null then
    raise exception 'A voided payment cannot be edited.' using errcode = '22023';
  end if;
  perform private.check_payment_fields(p_paid_on, p_method, p_received_by);
  update public.payments set
    paid_on = p_paid_on,
    method = p_method,
    reference = nullif(btrim(p_reference), ''),
    received_by = coalesce(p_received_by, v_old.received_by),
    note = nullif(btrim(p_note), '')
  where id = p_id returning * into v_new;
  perform private.audit('payment.edit', v_old.student_id,
    jsonb_build_object('payment_id', p_id, 'receipt_no', v_old.receipt_no,
      'was', jsonb_build_object('paid_on', v_old.paid_on, 'method', v_old.method, 'reference', v_old.reference,
                                'received_by', v_old.received_by, 'note', v_old.note),
      'now', jsonb_build_object('paid_on', v_new.paid_on, 'method', v_new.method, 'reference', v_new.reference,
                                'received_by', v_new.received_by, 'note', v_new.note)),
    v_old.amount, btrim(p_reason),
    case when v_old.family_id is not null then 'family' else 'student' end,
    coalesce(v_old.family_id, v_old.student_id)::text);
  return v_new;
end;
$$;
revoke all on function public.edit_payment(uuid, date, text, text, uuid, text, text) from public, anon;
grant execute on function public.edit_payment(uuid, date, text, text, uuid, text, text) to authenticated;

create function public.void_payment(p_id uuid, p_reason text)
returns public.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.payments;
  v_new public.payments;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can void a payment.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  select * into v_old from public.payments where id = p_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_old.voided_at is not null then
    raise exception 'This payment is already voided.' using errcode = '22023';
  end if;
  update public.payments set voided_at = now(), voided_by = (select auth.uid()), void_reason = btrim(p_reason)
  where id = p_id returning * into v_new;
  perform private.audit('payment.void', v_old.student_id,
    jsonb_build_object('payment_id', p_id, 'receipt_no', v_old.receipt_no, 'kind', v_old.kind),
    v_old.amount, btrim(p_reason),
    case when v_old.family_id is not null then 'family' else 'student' end,
    coalesce(v_old.family_id, v_old.student_id)::text);
  return v_new;
end;
$$;
revoke all on function public.void_payment(uuid, text) from public, anon;
grant execute on function public.void_payment(uuid, text) to authenticated;

-- Super Admin: a refund is a negative payment against one month.
create function public.record_refund(
  p_bill_id uuid,
  p_amount integer,
  p_paid_on date,
  p_method text,
  p_reason text
)
returns public.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bill public.bill_summary;
  v_payment public.payments;
  v_name text;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can record a refund.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a refund amount above ₩0.' using errcode = '22023';
  end if;
  perform private.check_payment_fields(p_paid_on, p_method, null);
  perform 1 from public.monthly_bills b where b.id = p_bill_id for update;
  select * into v_bill from public.bill_summary bs where bs.id = p_bill_id;
  if v_bill.id is null then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if p_amount > v_bill.paid then
    raise exception 'A refund cannot be more than was paid for this month (₩%).',
      to_char(v_bill.paid, 'FM999,999,999') using errcode = '22023';
  end if;

  insert into public.payments (receipt_no, kind, amount, paid_on, method, received_by, note, student_id, created_by)
  values (private.next_receipt_no(), 'refund', -p_amount, p_paid_on, p_method, (select auth.uid()),
          btrim(p_reason), v_bill.student_id, (select auth.uid()))
  returning * into v_payment;
  insert into public.payment_allocations (payment_id, bill_id, amount) values (v_payment.id, p_bill_id, -p_amount);

  select s.first_name || ' ' || s.last_name into v_name from public.students s where s.id = v_bill.student_id;
  perform private.audit('payment.refund', v_bill.student_id,
    jsonb_build_object('payment_id', v_payment.id, 'receipt_no', v_payment.receipt_no,
                       'month', to_char(v_bill.bill_month, 'YYYY-MM'), 'method', p_method),
    p_amount, btrim(p_reason));
  perform private.notify('refund',
    'Refund of ₩' || to_char(p_amount, 'FM999,999,999') || ' to ' || v_name || ' for ' || to_char(v_bill.bill_month, 'YYYY-MM'),
    btrim(p_reason), v_bill.student_id, null,
    jsonb_build_object('payment_id', v_payment.id, 'amount', p_amount));
  return v_payment;
end;
$$;
revoke all on function public.record_refund(uuid, integer, date, text, text) from public, anon;
grant execute on function public.record_refund(uuid, integer, date, text, text) to authenticated;

create function public.mark_receipt_emailed(p_payment_id uuid)
returns public.payments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.payments;
  v_new public.payments;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  select * into v_old from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  update public.payments set emailed_at = now(), email_count = email_count + 1
  where id = p_payment_id returning * into v_new;
  perform private.audit(case when v_old.email_count = 0 then 'receipt.email' else 'receipt.resend' end,
    v_old.student_id, jsonb_build_object('payment_id', p_payment_id, 'receipt_no', v_old.receipt_no,
                                         'times', v_new.email_count),
    null, null,
    case when v_old.family_id is not null then 'family' else 'student' end,
    coalesce(v_old.family_id, v_old.student_id)::text);
  return v_new;
end;
$$;
revoke all on function public.mark_receipt_emailed(uuid) from public, anon;
grant execute on function public.mark_receipt_emailed(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Waivers, stops and scholarships (spec 8.4, 8.5, 8.11)
-- ---------------------------------------------------------------------------
create function public.waive_bill(p_bill_id uuid, p_reason text)
returns public.monthly_bills
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bill public.bill_summary;
  v_new public.monthly_bills;
  v_name text;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can waive a month.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  perform 1 from public.monthly_bills b where b.id = p_bill_id for update;
  select * into v_bill from public.bill_summary bs where bs.id = p_bill_id;
  if v_bill.id is null then
    raise exception 'Bill not found.' using errcode = 'P0002';
  end if;
  if v_bill.waived_at is not null then
    raise exception 'This month is already waived.' using errcode = '22023';
  end if;
  if v_bill.balance <= 0 then
    raise exception 'Nothing is owed for this month.' using errcode = '22023';
  end if;
  update public.monthly_bills set waived_at = now(), waived_by = (select auth.uid()), waived_reason = btrim(p_reason)
  where id = p_bill_id returning * into v_new;

  select s.first_name || ' ' || s.last_name into v_name from public.students s where s.id = v_bill.student_id;
  perform private.audit('bill.waive', v_bill.student_id,
    jsonb_build_object('bill_id', p_bill_id, 'month', to_char(v_bill.bill_month, 'YYYY-MM'), 'paid', v_bill.paid),
    v_bill.balance, btrim(p_reason));
  perform private.notify('month_waived',
    to_char(v_bill.bill_month, 'YYYY-MM') || ' waived for ' || v_name
      || ' (₩' || to_char(v_bill.balance, 'FM999,999,999') || ')',
    btrim(p_reason), v_bill.student_id, null, jsonb_build_object('bill_id', p_bill_id, 'amount', v_bill.balance));
  return v_new;
end;
$$;
revoke all on function public.waive_bill(uuid, text) from public, anon;
grant execute on function public.waive_bill(uuid, text) to authenticated;

create function public.waive_admission(p_enrollment_id uuid, p_reason text)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
  v_line public.bill_lines;
  v_bill public.bill_summary;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can waive the admission fee.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  v_old := private.lock_enrollment(p_enrollment_id);
  if v_old.admission_status = 'not_charged' then
    raise exception 'The admission fee is not charged for this course.' using errcode = '22023';
  end if;
  if v_old.admission_status = 'waived' then
    raise exception 'The admission fee is already waived.' using errcode = '22023';
  end if;
  if v_old.admission_status = 'billed' then
    select * into v_line from public.bill_lines l
      where l.enrollment_id = p_enrollment_id and l.kind = 'admission' for update;
    perform 1 from public.monthly_bills b where b.id = v_line.bill_id for update;
    select * into v_bill from public.bill_summary bs where bs.id = v_line.bill_id;
    if v_bill.status in ('paid', 'waived') then
      raise exception 'That month is already paid or waived. Record a refund instead.' using errcode = '22023';
    end if;
    update public.bill_lines set waived_at = now(), waived_by = (select auth.uid()), waived_reason = btrim(p_reason)
    where id = v_line.id;
  end if;
  update public.enrollments set
    admission_status = 'waived',
    admission_waived_by = (select auth.uid()),
    admission_waived_at = now(),
    admission_waived_reason = btrim(p_reason)
  where id = p_enrollment_id returning * into v_new;
  perform private.audit('admission.waive', v_old.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'was', v_old.admission_status, 'bill_line_id', v_line.id),
    coalesce(v_line.amount, public.fee_for_month('admission', null, private.current_month())), btrim(p_reason));
  return v_new;
end;
$$;
revoke all on function public.waive_admission(uuid, text) from public, anon;
grant execute on function public.waive_admission(uuid, text) to authenticated;

-- Stop billing after a chosen month (never mid-month).
create function public.stop_billing(p_student_id uuid, p_last_month date, p_reason text)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
  v_month date := date_trunc('month', p_last_month)::date;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  v_old := private.lock_student(p_student_id);
  if v_month is null or v_month < private.current_month() then
    raise exception 'The last billed month must be this month or later.' using errcode = '22023';
  end if;
  if v_month > (private.current_month() + interval '24 months')::date then
    raise exception 'Choose a last month within two years.' using errcode = '22023';
  end if;
  if exists (select 1 from public.monthly_bills b where b.student_id = p_student_id and b.bill_month > v_month) then
    raise exception 'A later month is already billed.' using errcode = '22023';
  end if;
  update public.students set
    billing_stops_after = v_month,
    billing_stop_reason = btrim(p_reason),
    billing_stop_by = (select auth.uid()),
    billing_stop_at = now()
  where id = p_student_id returning * into v_new;
  perform private.audit('billing.stop', p_student_id,
    jsonb_build_object('last_month', to_char(v_month, 'YYYY-MM'),
                       'was', to_char(v_old.billing_stops_after, 'YYYY-MM')), null, btrim(p_reason));
  perform private.notify('billing_stopped',
    'Billing stops after ' || to_char(v_month, 'YYYY-MM') || ' for ' || v_new.first_name || ' ' || v_new.last_name,
    btrim(p_reason), p_student_id, null, jsonb_build_object('last_month', v_month));
  return v_new;
end;
$$;
revoke all on function public.stop_billing(uuid, date, text) from public, anon;
grant execute on function public.stop_billing(uuid, date, text) to authenticated;

-- Undo a stop before it takes effect (while the last billed month has not passed).
create function public.resume_billing(p_student_id uuid, p_reason text)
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
  v_old := private.lock_student(p_student_id);
  if v_old.billing_stops_after is null then
    raise exception 'Billing is not stopped for this student.' using errcode = '22023';
  end if;
  if v_old.billing_stops_after < private.current_month() then
    raise exception 'The stop has already taken effect. Start a course again instead.' using errcode = '22023';
  end if;
  update public.students set
    billing_stops_after = null, billing_stop_reason = null, billing_stop_by = null, billing_stop_at = null
  where id = p_student_id returning * into v_new;
  perform private.audit('billing.resume', p_student_id,
    jsonb_build_object('was', to_char(v_old.billing_stops_after, 'YYYY-MM')), null, nullif(btrim(p_reason), ''));
  return v_new;
end;
$$;
revoke all on function public.resume_billing(uuid, text) from public, anon;
grant execute on function public.resume_billing(uuid, text) to authenticated;

-- End scholarship: the full discount stops after this month; from next
-- month the standard fee applies. The student stays.
create function public.end_scholarship(p_enrollment_id uuid, p_reason text)
returns public.enrollments
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.enrollments;
  v_new public.enrollments;
  v_fee record;
  v_name text;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Give a reason (3 to 500 characters).' using errcode = '22023';
  end if;
  v_old := private.lock_enrollment(p_enrollment_id);
  if not private.enrollment_is_open(v_old.start_month, v_old.end_month) or v_old.course_id is null then
    raise exception 'This course is not open.' using errcode = '22023';
  end if;
  if v_old.discount_ends_after is not null then
    raise exception 'The scholarship already ends after %.', to_char(v_old.discount_ends_after, 'YYYY-MM')
      using errcode = '22023';
  end if;
  select * into v_fee from public.enrollment_fee_at(p_enrollment_id, private.current_month());
  if v_fee.standard_fee = 0 or v_fee.net > 0 then
    raise exception 'Only a fully covered course (₩0 a month) has a scholarship to end.' using errcode = '22023';
  end if;
  update public.enrollments set discount_ends_after = private.current_month()
  where id = p_enrollment_id returning * into v_new;
  select s.first_name || ' ' || s.last_name into v_name from public.students s where s.id = v_old.student_id;
  perform private.audit('scholarship.end', v_old.student_id,
    jsonb_build_object('enrollment_id', p_enrollment_id, 'ends_after', to_char(v_new.discount_ends_after, 'YYYY-MM'),
                       'source', v_fee.source, 'fund', v_fee.fund, 'coupon', v_fee.coupon_code),
    v_fee.standard_fee, btrim(p_reason));
  perform private.notify('scholarship_ended',
    'Scholarship ends after ' || to_char(v_new.discount_ends_after, 'YYYY-MM') || ' for ' || v_name,
    btrim(p_reason), v_old.student_id, p_enrollment_id,
    jsonb_build_object('ends_after', v_new.discount_ends_after));
  return v_new;
end;
$$;
revoke all on function public.end_scholarship(uuid, text) from public, anon;
grant execute on function public.end_scholarship(uuid, text) to authenticated;

-- Private helpers are not part of the API.
revoke all on function private.bill_student(uuid, date), private.finish_ended_scholarships(),
  private.next_receipt_no(), private.bill_started_enrollment(), private.block_money_change(),
  private.block_truncate() from public;
