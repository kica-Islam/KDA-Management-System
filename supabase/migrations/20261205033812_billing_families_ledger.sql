-- Phase 3b — Billing (rest): families (spec 8.6), the discount ledger
-- screens (spec 9.3), coupon totals from the ledger (spec 9.1) and the
-- archive rule for unpaid months.

-- ---------------------------------------------------------------------------
-- Families
-- ---------------------------------------------------------------------------
create function private.family_limit()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(greatest(coalesce((private.billing_setting('family_size_limit') #>> '{}')::integer, 6), 2), 12);
$$;

-- The size limit holds on every path that sets students.family_id.
create function private.check_family_size()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_limit integer := private.family_limit();
begin
  if new.family_id is not null and (tg_op = 'INSERT' or new.family_id is distinct from old.family_id) then
    perform 1 from public.families f where f.id = new.family_id for update;
    select count(*) into v_count from public.students s where s.family_id = new.family_id and s.id <> new.id;
    if v_count >= v_limit then
      raise exception 'A family can have at most % students (Settings → Billing).', v_limit using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger students_family_size
  before insert or update of family_id on public.students
  for each row execute function private.check_family_size();

create function private.check_family_fields(p_name text, p_email text, p_phone text, p_note text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'Give the family a name (up to 120 characters).' using errcode = '22023';
  end if;
  if nullif(btrim(p_email), '') is not null and btrim(p_email) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email or leave it empty.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_phone, '')) > 30 then
    raise exception 'The phone number is too long.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'The note is too long (2,000 characters at most).' using errcode = '22023';
  end if;
end;
$$;

create function private.join_family(p_family public.families, p_student_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_other text;
begin
  v_student := private.lock_student(p_student_id);
  if v_student.archived_at is not null then
    raise exception '% is archived. Restore them before adding them to a family.',
      v_student.first_name || ' ' || v_student.last_name using errcode = '22023';
  end if;
  if v_student.family_id = p_family.id then
    return;
  end if;
  if v_student.family_id is not null then
    select f.name into v_other from public.families f where f.id = v_student.family_id;
    raise exception '% is already in the family "%". Remove them from it first.',
      v_student.first_name || ' ' || v_student.last_name, v_other using errcode = '22023';
  end if;
  update public.students set family_id = p_family.id where id = p_student_id;
  perform private.audit('family.add_child', p_student_id,
    jsonb_build_object('family_id', p_family.id, 'family', p_family.name));
end;
$$;

create function public.create_family(
  p_name text,
  p_email text,
  p_phone text,
  p_note text,
  p_student_ids uuid[]
)
returns public.families
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family public.families;
  v_id uuid;
  v_ids uuid[] := array(select distinct x from unnest(coalesce(p_student_ids, '{}')) x where x is not null);
begin
  perform private.require_admin();
  perform private.mark_rpc();
  perform private.check_family_fields(p_name, p_email, p_phone, p_note);
  if cardinality(v_ids) = 0 then
    raise exception 'Choose at least one student for the family.' using errcode = '22023';
  end if;
  if cardinality(v_ids) > private.family_limit() then
    raise exception 'A family can have at most % students (Settings → Billing).', private.family_limit() using errcode = '22023';
  end if;

  insert into public.families (name, email, phone, note, created_by)
  values (btrim(p_name), nullif(lower(btrim(p_email)), ''), nullif(btrim(p_phone), ''), nullif(btrim(p_note), ''),
          (select auth.uid()))
  returning * into v_family;
  foreach v_id in array v_ids loop
    perform private.join_family(v_family, v_id);
  end loop;
  perform private.audit('family.create', null,
    jsonb_build_object('name', v_family.name, 'students', to_jsonb(v_ids)), null, null, 'family', v_family.id::text);
  return v_family;
end;
$$;

create function public.update_family(p_id uuid, p_name text, p_email text, p_phone text, p_note text)
returns public.families
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.families;
  v_new public.families;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  perform private.check_family_fields(p_name, p_email, p_phone, p_note);
  select * into v_old from public.families where id = p_id for update;
  if not found then
    raise exception 'Family not found.' using errcode = 'P0002';
  end if;
  update public.families set
    name = btrim(p_name),
    email = nullif(lower(btrim(p_email)), ''),
    phone = nullif(btrim(p_phone), ''),
    note = nullif(btrim(p_note), '')
  where id = p_id returning * into v_new;
  perform private.audit('family.update', null,
    jsonb_build_object('was', jsonb_build_object('name', v_old.name, 'email', v_old.email, 'phone', v_old.phone),
                       'now', jsonb_build_object('name', v_new.name, 'email', v_new.email, 'phone', v_new.phone)),
    null, null, 'family', p_id::text);
  return v_new;
end;
$$;

create function public.add_to_family(p_family_id uuid, p_student_id uuid)
returns public.families
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family public.families;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  select * into v_family from public.families where id = p_family_id for update;
  if not found then
    raise exception 'Family not found.' using errcode = 'P0002';
  end if;
  perform private.join_family(v_family, p_student_id);
  return v_family;
end;
$$;

create function public.remove_from_family(p_student_id uuid, p_reason text)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_student public.students;
  v_family public.families;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if char_length(coalesce(p_reason, '')) > 500 then
    raise exception 'The reason is too long (500 characters at most).' using errcode = '22023';
  end if;
  v_student := private.lock_student(p_student_id);
  if v_student.family_id is null then
    return v_student;
  end if;
  select * into v_family from public.families where id = v_student.family_id;
  update public.students set family_id = null where id = p_student_id returning * into v_student;
  perform private.audit('family.remove_child', p_student_id,
    jsonb_build_object('family_id', v_family.id, 'family', v_family.name), null, p_reason);
  return v_student;
end;
$$;

-- Super Admin: delete an empty family that never paid.
create function public.delete_family(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_family public.families;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can delete a family.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  select * into v_family from public.families where id = p_id for update;
  if not found then
    raise exception 'Family not found.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.students s where s.family_id = p_id) then
    raise exception 'Remove every student from the family first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.payments p where p.family_id = p_id) then
    raise exception 'This family has payments on record, so it is kept.' using errcode = '22023';
  end if;
  delete from public.families where id = p_id;
  perform private.audit('family.delete', null, jsonb_build_object('name', v_family.name), null, null, 'family', p_id::text);
end;
$$;

-- Families to suggest for a student: matched by email or phone, either on
-- the family's own contact or on a child already in it; and students with
-- the same email or phone who have no family yet (to start one together).
create function public.family_suggestions(p_student_id uuid)
returns table (kind text, family_id uuid, student_id uuid, name text, matched_on text, children integer)
language sql
stable
set search_path = ''
as $$
  with me as (
    select s.id, s.email, regexp_replace(s.phone, '\D', '', 'g') as phone, s.family_id
    from public.students s where s.id = p_student_id
  ),
  sibs as (
    select o.id, o.family_id, o.first_name || ' ' || o.last_name as name, o.student_no,
      case when o.email = me.email then 'email' else 'phone' end as matched_on
    from public.students o, me
    where o.id <> me.id and o.archived_at is null
      and (o.email = me.email or (length(me.phone) >= 7 and regexp_replace(o.phone, '\D', '', 'g') = me.phone))
  ),
  fams as (
    select s.family_id as id, s.matched_on from sibs s where s.family_id is not null
    union all
    select f.id, case when f.email = me.email then 'email' else 'phone' end
    from public.families f, me
    where f.email = me.email
       or (length(me.phone) >= 7 and regexp_replace(coalesce(f.phone, ''), '\D', '', 'g') = me.phone)
  )
  select * from (
    select 'family'::text, f.id, null::uuid, f.name,
      string_agg(distinct x.matched_on, ' and ' order by x.matched_on),
      (select count(*)::integer from public.students c where c.family_id = f.id)
    from fams x join public.families f on f.id = x.id
    where f.id is distinct from (select me.family_id from me)
    group by f.id, f.name
    order by f.name
  ) families
  union all
  select * from (
    select 'student'::text, null::uuid, s.id, s.name, s.matched_on, null::integer
    from sibs s where s.family_id is null
    order by s.student_no
  ) students;
$$;

revoke all on function private.join_family(public.families, uuid) from public, anon, authenticated;
revoke all on function public.create_family(text, text, text, text, uuid[]) from public, anon;
revoke all on function public.update_family(uuid, text, text, text, text) from public, anon;
revoke all on function public.add_to_family(uuid, uuid) from public, anon;
revoke all on function public.remove_from_family(uuid, text) from public, anon;
revoke all on function public.delete_family(uuid) from public, anon;
revoke all on function public.family_suggestions(uuid) from public, anon;
grant execute on function public.create_family(text, text, text, text, uuid[]) to authenticated;
grant execute on function public.update_family(uuid, text, text, text, text) to authenticated;
grant execute on function public.add_to_family(uuid, uuid) to authenticated;
grant execute on function public.remove_from_family(uuid, text) to authenticated;
grant execute on function public.delete_family(uuid) to authenticated;
grant execute on function public.family_suggestions(uuid) to authenticated;

-- One row per family: children and this month's money (spec 8.6).
create view public.family_list
with (security_invoker = true)
as
select
  f.id,
  f.name,
  f.email,
  f.phone,
  f.note,
  f.created_at,
  coalesce(k.children, 0) as children,
  coalesce(k.names, '{}') as child_names,
  coalesce(k.monthly_fee, 0) as monthly_fee,
  coalesce(k.due, 0) as due_this_month,
  coalesce(k.paid, 0) as paid_this_month,
  coalesce(k.balance, 0) as balance_this_month,
  coalesce(k.owed_earlier, 0) as owed_earlier,
  coalesce(k.owed_months, 0) as owed_months,
  lower(concat_ws(' ', f.name, f.email, regexp_replace(coalesce(f.phone, ''), '\D', '', 'g'), k.search)) as search_text
from public.families f
left join lateral (
  select
    count(*)::integer as children,
    array_agg(sb.full_name order by sb.student_no) as names,
    sum(case when sb.on_billing and not sb.stopped and sb.archived_at is null then sb.monthly_fee else 0 end)::integer as monthly_fee,
    sum(sb.due_this_month)::integer as due,
    sum(sb.paid_this_month)::integer as paid,
    sum(sb.balance_this_month)::integer as balance,
    sum(sb.owed_earlier)::integer as owed_earlier,
    sum(sb.owed_months)::integer as owed_months,
    string_agg(sb.search_text, ' ') as search
  from public.student_billing sb
  where sb.family_id = f.id
) k on true;

revoke all on public.family_list from anon;
grant select on public.family_list to authenticated;

-- ---------------------------------------------------------------------------
-- Discount ledger (spec 9.3): rows with the student, course and coupon.
-- ---------------------------------------------------------------------------
create view public.discount_ledger_list
with (security_invoker = true)
as
select
  l.id,
  l.month,
  l.student_id,
  s.student_no,
  s.first_name || ' ' || s.last_name as full_name,
  s.guardian_name,
  s.date_of_birth,
  s.phone,
  s.status,
  s.archived_at,
  l.enrollment_id,
  l.course_id,
  c.name as course_name,
  t.name as track_name,
  l.fund,
  l.reason,
  l.coupon_id,
  cp.code as coupon_code,
  bl.standard_amount,
  bl.amount as charged_amount,
  l.amount,
  l.created_at,
  lower(concat_ws(' ', s.first_name, s.last_name, s.first_name || s.last_name, s.guardian_name,
    s.student_no::text, regexp_replace(s.phone, '\D', '', 'g'), cp.code)) as search_text
from public.discount_ledger l
join public.students s on s.id = l.student_id
join public.courses c on c.id = l.course_id
join public.bill_lines bl on bl.id = l.bill_line_id
left join public.enrollments e on e.id = l.enrollment_id
left join public.tracks t on t.id = e.track_id
left join public.coupons cp on cp.id = l.coupon_id;

revoke all on public.discount_ledger_list from anon;
grant select on public.discount_ledger_list to authenticated;

-- Coupon list: "Total discount given" comes from the ledger (spec 9.1), not
-- from the redemption snapshot.
drop view public.coupon_list;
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
  coalesce(g.total_given, 0) as total_given,
  coalesce(g.months_counted, 0) as months_counted,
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
  select count(*)::integer as uses
  from public.coupon_redemptions r
  where r.coupon_id = c.id and r.removed_at is null
) u on true
left join lateral (
  select sum(l.amount)::integer as total_given, count(*)::integer as months_counted
  from public.discount_ledger l
  where l.coupon_id = c.id
) g on true;

revoke all on public.coupon_list from anon;
grant select on public.coupon_list to authenticated;

-- ---------------------------------------------------------------------------
-- Archive rule: not while months are unpaid (confirmed by the owner).
-- ---------------------------------------------------------------------------
create or replace function public.archive_student(p_id uuid)
returns public.students
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.students;
  v_new public.students;
  v_owed integer;
  v_months integer;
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
  select coalesce(sum(bs.balance), 0)::integer, count(*)::integer into v_owed, v_months
    from public.bill_summary bs where bs.student_id = p_id and bs.balance > 0;
  if v_months > 0 then
    raise exception 'This student still owes ₩% for % month(s). Record the payment or waive the months before archiving.',
      to_char(v_owed, 'FM999,999,999'), v_months using errcode = '22023';
  end if;
  update public.students set archived_at = now(), archived_by = (select auth.uid())
  where id = p_id returning * into v_new;
  perform private.audit('student.archive', p_id, jsonb_build_object('status', v_new.status));
  return v_new;
end;
$$;
