-- Phase 4a: teachers, rooms, classes, routine and attendance (spec 6, 7).
--
-- Teachers never log in: they are records kept by admins.
-- Salary is Super Admin only, enforced here (RLS + functions), not only in the UI:
--   * teacher_salaries has no read policy for plain admins and no write grants at all;
--   * set_teacher_salary refuses anyone who is not a Super Admin;
--   * teacher_list (security_invoker) therefore returns an empty salary to plain admins;
--   * the audit log records that a salary changed, never the amount or the reason
--     (every admin can read the audit log).
-- All other writes go through the functions below (default deny for direct writes).

create type public.employment_type as enum ('full_time', 'part_time', 'volunteer');
create type public.teacher_status as enum ('active', 'inactive');
create type public.class_status as enum ('active', 'closed');
create type public.attendance_mark as enum ('present', 'absent', 'late', 'excused');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.weekday_of(p_date date)
returns public.weekday
language sql
stable
set search_path = ''
as $$
  select (array['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']::public.weekday[])[extract(dow from p_date)::integer + 1];
$$;

-- The track (if any) must belong to the row's course. Used by teacher_courses and classes.
create function private.track_matches_course()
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

-- Changed columns between two rows, for the audit log.
create function private.row_changes(p_old jsonb, p_new jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', p_old -> k, 'to', p_new -> k)), '{}'::jsonb)
  from jsonb_object_keys(p_new) as k
  where k not in ('updated_at', 'created_at') and (p_old -> k) is distinct from (p_new -> k);
$$;

grant execute on function private.weekday_of(date) to authenticated, service_role;

-- Fix: a trigger created without arguments gets tg_argv = NULL, so `to_jsonb(new) - tg_argv`
-- was NULL and every UPDATE passed. Fully insert-only tables (payment_allocations,
-- discount_ledger, teacher_salaries) now refuse updates as intended.
create or replace function private.block_money_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_allowed text[] := coalesce(tg_argv, '{}'::text[]);
begin
  if tg_op = 'DELETE' then
    raise exception '% rows are never deleted.', tg_table_name using errcode = '42501';
  end if;
  -- UPDATE: only the columns listed in the trigger arguments may change.
  if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
    if cardinality(v_allowed) = 0 then
      raise exception '% rows are never changed.', tg_table_name using errcode = '42501';
    end if;
    raise exception 'Only % can change on %.', array_to_string(v_allowed, ', '), tg_table_name using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Teachers (spec 6)
-- ---------------------------------------------------------------------------
create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (length(btrim(first_name)) between 1 and 60),
  last_name text not null check (length(btrim(last_name)) between 1 and 60),
  gender public.gender not null,
  phone text check (length(phone) <= 30),
  email text check (email = lower(email) and length(email) between 3 and 254),
  address text check (length(address) <= 300),
  languages text[] not null default '{}',
  joined_on date not null,
  employment_type public.employment_type not null default 'part_time',
  status public.teacher_status not null default 'active',
  left_on date,
  notes text check (length(notes) <= 2000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teachers_left_has_date check ((status = 'inactive') = (left_on is not null)),
  constraint teachers_left_after_joined check (left_on is null or left_on >= joined_on)
);
comment on table public.teachers is 'Teacher records kept by admins. Teachers never log in. Salary lives in teacher_salaries.';

create trigger teachers_set_updated_at
  before update on public.teachers
  for each row execute function private.set_updated_at();

create table public.teacher_courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  track_id uuid references public.tracks (id) on delete restrict
);
comment on column public.teacher_courses.track_id is 'Null = every track of the course.';
create unique index teacher_courses_unique
  on public.teacher_courses (teacher_id, course_id, coalesce(track_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index teacher_courses_course_idx on public.teacher_courses (course_id);

create trigger teacher_courses_track_matches
  before insert or update on public.teacher_courses
  for each row execute function private.track_matches_course();

create table public.teacher_salaries (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.teachers (id) on delete restrict,
  amount integer not null check (amount between 0 and 100000000),
  effective_from date not null,
  reason text check (length(reason) <= 500),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
comment on table public.teacher_salaries is
  'Monthly salary history (won). Super Admin only. Insert-only: past entries are never changed.';
create index teacher_salaries_teacher_idx on public.teacher_salaries (teacher_id, effective_from desc, id desc);

create trigger teacher_salaries_guard before update or delete on public.teacher_salaries
  for each row execute function private.block_money_change();
create trigger teacher_salaries_no_truncate before truncate on public.teacher_salaries
  for each statement execute function private.block_truncate();

-- ---------------------------------------------------------------------------
-- Rooms and classes (spec 7.1)
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  capacity integer check (capacity between 1 and 500),
  note text check (length(note) <= 300),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index rooms_name_unique on public.rooms (lower(btrim(name)));

create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function private.set_updated_at();

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  course_id uuid not null references public.courses (id) on delete restrict,
  track_id uuid references public.tracks (id) on delete restrict,
  teacher_id uuid references public.teachers (id) on delete restrict,
  room_id uuid references public.rooms (id) on delete restrict,
  capacity integer check (capacity between 1 and 200),
  status public.class_status not null default 'active',
  note text check (length(note) <= 1000),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index classes_name_unique on public.classes (lower(btrim(name)));
create index classes_teacher_idx on public.classes (teacher_id);
create index classes_room_idx on public.classes (room_id);
create index classes_course_idx on public.classes (course_id);

create trigger classes_set_updated_at
  before update on public.classes
  for each row execute function private.set_updated_at();
create trigger classes_track_matches
  before insert or update on public.classes
  for each row execute function private.track_matches_course();

create table public.class_slots (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  day public.weekday not null,
  starts_at time not null,
  ends_at time not null,
  constraint class_slots_time_order check (ends_at > starts_at),
  constraint class_slots_unique unique (class_id, day, starts_at)
);
create index class_slots_day_idx on public.class_slots (day, starts_at);

-- Which enrollment is in which class. Removing a student sets left_on (history kept).
create table public.class_students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  enrollment_id uuid not null references public.enrollments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  joined_on date not null,
  left_on date,
  added_by uuid references public.profiles (id),
  removed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint class_students_dates check (left_on is null or left_on >= joined_on)
);
create unique index class_students_one_active
  on public.class_students (class_id, enrollment_id) where left_on is null;
create index class_students_student_idx on public.class_students (student_id);
create index class_students_class_idx on public.class_students (class_id);

-- ---------------------------------------------------------------------------
-- Attendance (spec 7.3)
-- ---------------------------------------------------------------------------
create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  session_date date not null,
  taken_by uuid references public.profiles (id),
  taken_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint attendance_sessions_unique unique (class_id, session_date)
);
create index attendance_sessions_date_idx on public.attendance_sessions (session_date);

create table public.attendance_marks (
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  mark public.attendance_mark not null,
  note text check (length(note) <= 300),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index attendance_marks_student_idx on public.attendance_marks (student_id);

-- Absence alert threshold (spec 7.3). Edited in Settings → Notifications (Phase 4b).
insert into public.settings (key, value) values ('notifications', '{"absence_threshold": 3}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security: admins read; writes only through the functions below
-- ---------------------------------------------------------------------------
alter table public.teachers enable row level security;
alter table public.teacher_courses enable row level security;
alter table public.teacher_salaries enable row level security;
alter table public.rooms enable row level security;
alter table public.classes enable row level security;
alter table public.class_slots enable row level security;
alter table public.class_students enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_marks enable row level security;

create policy "Admins read teachers" on public.teachers
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read teacher courses" on public.teacher_courses
  for select to authenticated using ((select private.is_admin()));
create policy "Super Admins read salaries" on public.teacher_salaries
  for select to authenticated using ((select private.is_super_admin()));
create policy "Admins read rooms" on public.rooms
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read classes" on public.classes
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read class slots" on public.class_slots
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read class students" on public.class_students
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read attendance sessions" on public.attendance_sessions
  for select to authenticated using ((select private.is_admin()));
create policy "Admins read attendance marks" on public.attendance_marks
  for select to authenticated using ((select private.is_admin()));

revoke all on public.teachers, public.teacher_courses, public.teacher_salaries, public.rooms, public.classes,
  public.class_slots, public.class_students, public.attendance_sessions, public.attendance_marks from anon;
revoke insert, update, delete, truncate on public.teachers, public.teacher_courses, public.teacher_salaries,
  public.rooms, public.classes, public.class_slots, public.class_students, public.attendance_sessions,
  public.attendance_marks from authenticated;
grant select on public.teachers, public.teacher_courses, public.teacher_salaries, public.rooms, public.classes,
  public.class_slots, public.class_students, public.attendance_sessions, public.attendance_marks to authenticated;
revoke all on sequence public.teacher_salaries_id_seq from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Teacher functions
-- ---------------------------------------------------------------------------
create function public.save_teacher(p_id uuid, p jsonb)
returns public.teachers
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.teachers;
  v_new public.teachers;
  v_status public.teacher_status := coalesce(private.jtext(p, 'status'), 'active')::public.teacher_status;
  v_left date := case when v_status = 'inactive' then (private.jtext(p, 'left_on'))::date end;
  -- Distinct, in the order given.
  v_languages text[] := array(
    select s.v from (
      select btrim(t.x) as v, min(t.n) as n
      from jsonb_array_elements_text(coalesce(p -> 'languages', '[]'::jsonb)) with ordinality as t(x, n)
      where btrim(t.x) <> ''
      group by btrim(t.x)
    ) s
    order by s.n
    limit 12);
  v_course record;
  v_courses jsonb := coalesce(p -> 'courses', '[]'::jsonb);
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if private.jtext(p, 'first_name') is null or private.jtext(p, 'last_name') is null then
    raise exception 'Enter the first and last name.' using errcode = '22023';
  end if;
  if private.jtext(p, 'gender') is null then
    raise exception 'Choose the gender.' using errcode = '22023';
  end if;
  if private.jtext(p, 'joined_on') is null then
    raise exception 'Enter the joining date.' using errcode = '22023';
  end if;
  if v_status = 'inactive' and v_left is null then
    raise exception 'Enter the leaving date for an inactive teacher.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_courses) <> 'array' or jsonb_array_length(v_courses) > 20 then
    raise exception 'Choose at most 20 courses and tracks.' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.teachers (first_name, last_name, gender, phone, email, address, languages, joined_on,
                                 employment_type, status, left_on, notes, created_by)
    values (private.jtext(p, 'first_name'), private.jtext(p, 'last_name'), (private.jtext(p, 'gender'))::public.gender,
            private.jtext(p, 'phone'), lower(private.jtext(p, 'email')), private.jtext(p, 'address'), v_languages,
            (private.jtext(p, 'joined_on'))::date,
            coalesce(private.jtext(p, 'employment_type'), 'part_time')::public.employment_type,
            v_status, v_left, private.jtext(p, 'notes'), (select auth.uid()))
    returning * into v_new;
  else
    select * into v_old from public.teachers where id = p_id for update;
    if not found then
      raise exception 'Teacher not found.' using errcode = 'P0002';
    end if;
    update public.teachers set
      first_name = private.jtext(p, 'first_name'),
      last_name = private.jtext(p, 'last_name'),
      gender = (private.jtext(p, 'gender'))::public.gender,
      phone = private.jtext(p, 'phone'),
      email = lower(private.jtext(p, 'email')),
      address = private.jtext(p, 'address'),
      languages = v_languages,
      joined_on = (private.jtext(p, 'joined_on'))::date,
      employment_type = coalesce(private.jtext(p, 'employment_type'), 'part_time')::public.employment_type,
      status = v_status,
      left_on = v_left,
      notes = private.jtext(p, 'notes')
    where id = p_id
    returning * into v_new;
  end if;

  -- Courses and tracks taught: replace the set.
  delete from public.teacher_courses where teacher_id = v_new.id;
  for v_course in
    select distinct (x ->> 'course_id')::uuid as course_id, nullif(x ->> 'track_id', '')::uuid as track_id
    from jsonb_array_elements(v_courses) x
  loop
    if not exists (select 1 from public.courses c where c.id = v_course.course_id) then
      raise exception 'A chosen course no longer exists.' using errcode = '22023';
    end if;
    insert into public.teacher_courses (teacher_id, course_id, track_id)
    values (v_new.id, v_course.course_id, v_course.track_id)
    on conflict do nothing;
  end loop;

  if v_old.id is null then
    perform private.audit('teacher.create', null,
      jsonb_build_object('name', v_new.first_name || ' ' || v_new.last_name, 'courses', v_courses),
      null, null, 'teacher', v_new.id::text);
  else
    perform private.audit('teacher.update', null,
      jsonb_build_object('name', v_new.first_name || ' ' || v_new.last_name,
                         'changes', private.row_changes(to_jsonb(v_old), to_jsonb(v_new)),
                         'courses', v_courses),
      null, null, 'teacher', v_new.id::text);
  end if;
  return v_new;
end;
$$;

-- Super Admin only. The audit entry says that the salary changed and from when,
-- never the amount or the reason: every admin can read the audit log.
create function public.set_teacher_salary(p_teacher_id uuid, p_amount integer, p_effective_from date, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_first boolean;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can see or change teacher salaries.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  select first_name || ' ' || last_name into v_name from public.teachers where id = p_teacher_id for update;
  if not found then
    raise exception 'Teacher not found.' using errcode = 'P0002';
  end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000 then
    raise exception 'The salary must be a whole number of won between 0 and 100,000,000.' using errcode = '22023';
  end if;
  if p_effective_from is null then
    raise exception 'Enter the date the salary takes effect.' using errcode = '22023';
  end if;
  if length(p_reason) > 500 then
    raise exception 'Use 500 characters or fewer for the reason.' using errcode = '22023';
  end if;
  v_first := not exists (select 1 from public.teacher_salaries s where s.teacher_id = p_teacher_id);
  insert into public.teacher_salaries (teacher_id, amount, effective_from, reason, created_by)
  values (p_teacher_id, p_amount, p_effective_from, nullif(btrim(p_reason), ''), (select auth.uid()));
  perform private.audit(case when v_first then 'teacher.salary_set' else 'teacher.salary_change' end, null,
    jsonb_build_object('name', v_name, 'effective_from', p_effective_from),
    null, null, 'teacher', p_teacher_id::text);
end;
$$;

revoke all on function public.save_teacher(uuid, jsonb) from public, anon;
grant execute on function public.save_teacher(uuid, jsonb) to authenticated;
revoke all on function public.set_teacher_salary(uuid, integer, date, text) from public, anon;
grant execute on function public.set_teacher_salary(uuid, integer, date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Room functions
-- ---------------------------------------------------------------------------
create function public.save_room(p_id uuid, p_name text, p_capacity integer, p_note text, p_active boolean)
returns public.rooms
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.rooms;
  v_new public.rooms;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_name is null or length(btrim(p_name)) not between 1 and 60 then
    raise exception 'Enter a room name (up to 60 characters).' using errcode = '22023';
  end if;
  if exists (select 1 from public.rooms r where lower(btrim(r.name)) = lower(btrim(p_name)) and r.id is distinct from p_id) then
    raise exception 'A room with this name already exists.' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.rooms (name, capacity, note, active)
    values (btrim(p_name), p_capacity, nullif(btrim(p_note), ''), coalesce(p_active, true))
    returning * into v_new;
    perform private.audit('room.create', null, jsonb_build_object('name', v_new.name), null, null, 'room', v_new.id::text);
  else
    select * into v_old from public.rooms where id = p_id for update;
    if not found then
      raise exception 'Room not found.' using errcode = 'P0002';
    end if;
    update public.rooms set name = btrim(p_name), capacity = p_capacity, note = nullif(btrim(p_note), ''),
      active = coalesce(p_active, true)
    where id = p_id returning * into v_new;
    perform private.audit('room.update', null,
      jsonb_build_object('name', v_new.name, 'changes', private.row_changes(to_jsonb(v_old), to_jsonb(v_new))),
      null, null, 'room', v_new.id::text);
  end if;
  return v_new;
end;
$$;

create function public.delete_room(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_room public.rooms;
  v_used integer;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  select * into v_room from public.rooms where id = p_id for update;
  if not found then
    raise exception 'Room not found.' using errcode = 'P0002';
  end if;
  select count(*) into v_used from public.classes c where c.room_id = p_id;
  if v_used > 0 then
    raise exception 'This room is used by % %. Mark it as not in use instead.', v_used,
      case when v_used = 1 then 'class' else 'classes' end using errcode = '22023';
  end if;
  delete from public.rooms where id = p_id;
  perform private.audit('room.delete', null, jsonb_build_object('name', v_room.name), null, null, 'room', p_id::text);
end;
$$;

revoke all on function public.save_room(uuid, text, integer, text, boolean) from public, anon;
grant execute on function public.save_room(uuid, text, integer, text, boolean) to authenticated;
revoke all on function public.delete_room(uuid) from public, anon;
grant execute on function public.delete_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Clash check (spec 7.2): the same teacher or room at overlapping times on the same day
-- ---------------------------------------------------------------------------
create function private.class_clashes(p_class_id uuid, p_teacher_id uuid, p_room_id uuid, p_slots jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'code', 'clash_' || k.kind,
      'kind', k.kind,
      'day', s.day,
      'starts_at', to_char(s.starts_at, 'HH24:MI'),
      'ends_at', to_char(s.ends_at, 'HH24:MI'),
      'other_class_id', oc.id,
      'other_class', oc.name,
      'other_starts_at', to_char(o.starts_at, 'HH24:MI'),
      'other_ends_at', to_char(o.ends_at, 'HH24:MI'))
      order by s.day, s.starts_at, k.kind), '[]'::jsonb)
  from jsonb_to_recordset(coalesce(p_slots, '[]'::jsonb)) as s(day public.weekday, starts_at time, ends_at time)
  join public.class_slots o on o.day = s.day and o.starts_at < s.ends_at and s.starts_at < o.ends_at
  join public.classes oc on oc.id = o.class_id and oc.status = 'active' and oc.id is distinct from p_class_id
  cross join lateral (values ('teacher'), ('room')) as k(kind)
  where (k.kind = 'teacher' and p_teacher_id is not null and oc.teacher_id = p_teacher_id)
     or (k.kind = 'room' and p_room_id is not null and oc.room_id = p_room_id);
$$;

-- Create or update a class with its weekly slots. Returns
--   {"status": "saved", "id": ...} or
--   {"status": "needs_confirmation", "warnings": [...]} when p_force is false and something needs a look.
create function public.save_class(p_id uuid, p jsonb, p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.classes;
  v_new public.classes;
  v_course_id uuid := (private.jtext(p, 'course_id'))::uuid;
  v_track_id uuid := (private.jtext(p, 'track_id'))::uuid;
  v_teacher_id uuid := (private.jtext(p, 'teacher_id'))::uuid;
  v_room_id uuid := (private.jtext(p, 'room_id'))::uuid;
  v_capacity integer := (private.jtext(p, 'capacity'))::integer;
  v_status public.class_status := coalesce(private.jtext(p, 'status'), 'active')::public.class_status;
  v_slots jsonb := coalesce(p -> 'slots', '[]'::jsonb);
  v_teacher public.teachers;
  v_room public.rooms;
  v_warnings jsonb := '[]'::jsonb;
  v_members integer;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if private.jtext(p, 'name') is null or length(private.jtext(p, 'name')) > 120 then
    raise exception 'Enter a class name (up to 120 characters).' using errcode = '22023';
  end if;
  if exists (select 1 from public.classes c where lower(btrim(c.name)) = lower(private.jtext(p, 'name'))
             and c.id is distinct from p_id) then
    raise exception 'Another class already has this name.' using errcode = '22023';
  end if;
  if v_course_id is null or not exists (select 1 from public.courses c where c.id = v_course_id) then
    raise exception 'Choose the course.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_slots) <> 'array' or jsonb_array_length(v_slots) > 14 then
    raise exception 'A class can have at most 14 weekly time slots.' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_slots) as s(day public.weekday, starts_at time, ends_at time)
    where s.day is null or s.starts_at is null or s.ends_at is null or s.ends_at <= s.starts_at
  ) then
    raise exception 'Each time slot needs a day, a start time and a later end time.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_slots) with ordinality as a(x, n)
    join jsonb_array_elements(v_slots) with ordinality as b(x, n)
      on a.n < b.n and a.x ->> 'day' = b.x ->> 'day'
     and (a.x ->> 'starts_at')::time < (b.x ->> 'ends_at')::time
     and (b.x ->> 'starts_at')::time < (a.x ->> 'ends_at')::time
  ) then
    raise exception 'Two time slots of this class overlap on the same day.' using errcode = '22023';
  end if;

  if v_teacher_id is not null then
    select * into v_teacher from public.teachers where id = v_teacher_id;
    if not found then
      raise exception 'The chosen teacher no longer exists.' using errcode = '22023';
    end if;
    if v_teacher.status = 'inactive' then
      raise exception '% is inactive. Choose an active teacher.', v_teacher.first_name || ' ' || v_teacher.last_name
        using errcode = '22023';
    end if;
  end if;
  if v_room_id is not null then
    select * into v_room from public.rooms where id = v_room_id;
    if not found or not v_room.active then
      raise exception 'The chosen room is not in use. Choose another room.' using errcode = '22023';
    end if;
  end if;

  if p_id is not null then
    select * into v_old from public.classes where id = p_id for update;
    if not found then
      raise exception 'Class not found.' using errcode = 'P0002';
    end if;
    select count(*) into v_members from public.class_students cs where cs.class_id = p_id and cs.left_on is null;
    if v_old.course_id <> v_course_id and v_members > 0 then
      raise exception 'Remove the students from this class before changing its course.' using errcode = '22023';
    end if;
  end if;

  -- Things to confirm before saving.
  if v_status = 'active' then
    v_warnings := v_warnings || private.class_clashes(p_id, v_teacher_id, v_room_id, v_slots);
    if v_teacher_id is not null and not exists (
      select 1 from public.teacher_courses tc
      where tc.teacher_id = v_teacher_id and tc.course_id = v_course_id
        and (tc.track_id is null or v_track_id is null or tc.track_id = v_track_id)
    ) then
      v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'teacher_course',
        'teacher', v_teacher.first_name || ' ' || v_teacher.last_name));
    end if;
    if v_capacity is not null and coalesce(v_members, 0) > v_capacity then
      v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'over_capacity',
        'members', v_members, 'capacity', v_capacity));
    end if;
  end if;
  if jsonb_array_length(v_warnings) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('status', 'needs_confirmation', 'warnings', v_warnings);
  end if;

  if p_id is null then
    insert into public.classes (name, course_id, track_id, teacher_id, room_id, capacity, status, note, created_by)
    values (private.jtext(p, 'name'), v_course_id, v_track_id, v_teacher_id, v_room_id, v_capacity, v_status,
            private.jtext(p, 'note'), (select auth.uid()))
    returning * into v_new;
  else
    update public.classes set
      name = private.jtext(p, 'name'), course_id = v_course_id, track_id = v_track_id, teacher_id = v_teacher_id,
      room_id = v_room_id, capacity = v_capacity, status = v_status, note = private.jtext(p, 'note')
    where id = p_id
    returning * into v_new;
  end if;

  delete from public.class_slots where class_id = v_new.id;
  insert into public.class_slots (class_id, day, starts_at, ends_at)
  select v_new.id, s.day, s.starts_at, s.ends_at
  from jsonb_to_recordset(v_slots) as s(day public.weekday, starts_at time, ends_at time);

  perform private.audit(case when v_old.id is null then 'class.create' else 'class.update' end, null,
    jsonb_build_object('name', v_new.name, 'slots', v_slots,
                       'changes', case when v_old.id is null then null
                                       else private.row_changes(to_jsonb(v_old), to_jsonb(v_new)) end,
                       'confirmed_warnings', case when jsonb_array_length(v_warnings) > 0 then v_warnings end),
    null, null, 'class', v_new.id::text);
  return jsonb_build_object('status', 'saved', 'id', v_new.id);
end;
$$;

-- Put a student's enrollment into a class (spec 7.1). The course must match.
-- Warnings (confirm with p_force): class full, no preferred day matches, teacher gender
-- differs from the student's preference, different track, the student already in another
-- class at an overlapping time.
create function public.assign_to_class(p_class_id uuid, p_enrollment_id uuid, p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_enrollment public.enrollments;
  v_student public.students;
  v_teacher public.teachers;
  v_members integer;
  v_days public.weekday[];
  v_warnings jsonb := '[]'::jsonb;
  v_id uuid;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  select * into v_class from public.classes where id = p_class_id for update;
  if not found then
    raise exception 'Class not found.' using errcode = 'P0002';
  end if;
  if v_class.status <> 'active' then
    raise exception 'This class is closed. Open it again before adding students.' using errcode = '22023';
  end if;
  select * into v_enrollment from public.enrollments where id = p_enrollment_id;
  if not found then
    raise exception 'Enrollment not found.' using errcode = 'P0002';
  end if;
  select * into v_student from public.students where id = v_enrollment.student_id;
  if v_student.archived_at is not null or v_student.status in ('left', 'cancelled') then
    raise exception '% is not a current student.', v_student.first_name || ' ' || v_student.last_name
      using errcode = '22023';
  end if;
  if not private.enrollment_is_open(v_enrollment.start_month, v_enrollment.end_month) then
    raise exception 'This course enrollment has ended.' using errcode = '22023';
  end if;
  if v_enrollment.course_id is distinct from v_class.course_id then
    raise exception 'This class is for %, but the enrollment is for %.',
      (select c.name from public.courses c where c.id = v_class.course_id),
      coalesce((select c.name from public.courses c where c.id = v_enrollment.course_id), 'no course yet')
      using errcode = '22023';
  end if;
  if exists (select 1 from public.class_students cs
             where cs.class_id = p_class_id and cs.enrollment_id = p_enrollment_id and cs.left_on is null) then
    raise exception '% is already in this class.', v_student.first_name || ' ' || v_student.last_name
      using errcode = '22023';
  end if;

  select count(*) into v_members from public.class_students cs where cs.class_id = p_class_id and cs.left_on is null;
  if v_class.capacity is not null and v_members >= v_class.capacity then
    v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'full',
      'members', v_members, 'capacity', v_class.capacity));
  end if;
  select array_agg(distinct s.day) into v_days from public.class_slots s where s.class_id = p_class_id;
  if cardinality(v_enrollment.preferred_days) > 0 and cardinality(v_days) > 0
     and not (v_enrollment.preferred_days && v_days) then
    v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'days',
      'preferred', to_jsonb(v_enrollment.preferred_days), 'class_days', to_jsonb(v_days)));
  end if;
  if v_class.teacher_id is not null and v_enrollment.teacher_pref <> 'none' then
    select * into v_teacher from public.teachers where id = v_class.teacher_id;
    if v_teacher.gender::text <> v_enrollment.teacher_pref::text then
      v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'gender',
        'preference', v_enrollment.teacher_pref, 'teacher', v_teacher.first_name || ' ' || v_teacher.last_name,
        'teacher_gender', v_teacher.gender));
    end if;
  end if;
  if v_class.track_id is not null and v_enrollment.track_id is distinct from v_class.track_id then
    v_warnings := v_warnings || jsonb_build_array(jsonb_build_object('code', 'track',
      'class_track', (select t.name from public.tracks t where t.id = v_class.track_id),
      'enrollment_track', (select t.name from public.tracks t where t.id = v_enrollment.track_id)));
  end if;
  -- The student already sits in another active class at an overlapping time.
  v_warnings := v_warnings || coalesce((
    select jsonb_agg(jsonb_build_object(
        'code', 'clash_student',
        'day', s.day,
        'starts_at', to_char(s.starts_at, 'HH24:MI'),
        'ends_at', to_char(s.ends_at, 'HH24:MI'),
        'other_class_id', oc.id,
        'other_class', oc.name,
        'other_starts_at', to_char(o.starts_at, 'HH24:MI'),
        'other_ends_at', to_char(o.ends_at, 'HH24:MI'))
        order by s.day, s.starts_at)
    from public.class_slots s
    join public.class_slots o on o.day = s.day and o.starts_at < s.ends_at and s.starts_at < o.ends_at
    join public.classes oc on oc.id = o.class_id and oc.status = 'active' and oc.id <> p_class_id
    where s.class_id = p_class_id
      and exists (select 1 from public.class_students cs
                  where cs.class_id = oc.id and cs.student_id = v_enrollment.student_id and cs.left_on is null)
  ), '[]'::jsonb);
  if jsonb_array_length(v_warnings) > 0 and not coalesce(p_force, false) then
    return jsonb_build_object('status', 'needs_confirmation', 'warnings', v_warnings);
  end if;

  insert into public.class_students (class_id, enrollment_id, student_id, joined_on, added_by)
  values (p_class_id, p_enrollment_id, v_enrollment.student_id, private.seoul_today(), (select auth.uid()))
  returning id into v_id;
  perform private.audit('class.assign', v_enrollment.student_id,
    jsonb_build_object('class_id', p_class_id, 'class', v_class.name, 'enrollment_id', p_enrollment_id,
                       'confirmed_warnings', case when jsonb_array_length(v_warnings) > 0 then v_warnings end));
  return jsonb_build_object('status', 'saved', 'id', v_id);
end;
$$;

-- Take a student out of a class. The membership row is kept with its leaving date.
create function public.remove_from_class(p_membership_id uuid, p_reason text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.class_students;
  v_class text;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  select * into v_row from public.class_students where id = p_membership_id for update;
  if not found or v_row.left_on is not null then
    raise exception 'This student is not in the class any more.' using errcode = 'P0002';
  end if;
  if length(p_reason) > 500 then
    raise exception 'Use 500 characters or fewer for the reason.' using errcode = '22023';
  end if;
  update public.class_students
  set left_on = greatest(private.seoul_today(), v_row.joined_on), removed_by = (select auth.uid())
  where id = p_membership_id;
  select name into v_class from public.classes where id = v_row.class_id;
  perform private.audit('class.remove', v_row.student_id,
    jsonb_build_object('class_id', v_row.class_id, 'class', v_class, 'enrollment_id', v_row.enrollment_id),
    null, p_reason);
end;
$$;

revoke all on function private.class_clashes(uuid, uuid, uuid, jsonb) from public, anon;
revoke all on function public.save_class(uuid, jsonb, boolean) from public, anon;
grant execute on function public.save_class(uuid, jsonb, boolean) to authenticated;
revoke all on function public.assign_to_class(uuid, uuid, boolean) from public, anon;
grant execute on function public.assign_to_class(uuid, uuid, boolean) to authenticated;
revoke all on function public.remove_from_class(uuid, text) from public, anon;
grant execute on function public.remove_from_class(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Attendance: take and correct (spec 7.3)
-- p_marks: [{"student_id": ..., "mark": "present|absent|late|excused", "note": "..."}]
-- First save logs attendance.take; later changes log attendance.correct per student, old → new.
-- ---------------------------------------------------------------------------
create function public.save_attendance(p_class_id uuid, p_date date, p_marks jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_class public.classes;
  v_session public.attendance_sessions;
  v_existed boolean;
  v_mark record;
  v_old public.attendance_marks;
  v_changed integer := 0;
  v_counts jsonb;
begin
  perform private.require_admin();
  perform private.mark_rpc();
  if p_date is null then
    raise exception 'Choose the date.' using errcode = '22023';
  end if;
  if p_date > private.seoul_today() then
    raise exception 'Attendance cannot be taken for a future date.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) = 0 then
    raise exception 'Mark at least one student.' using errcode = '22023';
  end if;
  select * into v_class from public.classes where id = p_class_id;
  if not found then
    raise exception 'Class not found.' using errcode = 'P0002';
  end if;

  select * into v_session from public.attendance_sessions
  where class_id = p_class_id and session_date = p_date for update;
  v_existed := found;
  if not v_existed and v_class.status <> 'active' then
    raise exception 'This class is closed.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_marks) as m(student_id uuid, mark public.attendance_mark, note text)
    where m.student_id is null or m.mark is null or length(m.note) > 300
       or not exists (
         select 1 from public.class_students cs
         where cs.class_id = p_class_id and cs.student_id = m.student_id
           and cs.joined_on <= p_date and (cs.left_on is null or cs.left_on >= p_date))
  ) then
    raise exception 'Some students were not in this class on that date. Reload the page and try again.'
      using errcode = '22023';
  end if;

  if not v_existed then
    insert into public.attendance_sessions (class_id, session_date, taken_by, updated_by)
    values (p_class_id, p_date, (select auth.uid()), (select auth.uid()))
    returning * into v_session;
  else
    update public.attendance_sessions set updated_by = (select auth.uid()), updated_at = now()
    where id = v_session.id;
  end if;

  for v_mark in
    select distinct on (m.student_id) m.student_id, m.mark, nullif(btrim(m.note), '') as note
    from jsonb_to_recordset(p_marks) as m(student_id uuid, mark public.attendance_mark, note text)
  loop
    select * into v_old from public.attendance_marks where session_id = v_session.id and student_id = v_mark.student_id;
    if not found then
      insert into public.attendance_marks (session_id, student_id, mark, note, updated_by)
      values (v_session.id, v_mark.student_id, v_mark.mark, v_mark.note, (select auth.uid()));
      if v_existed then
        v_changed := v_changed + 1;
        perform private.audit('attendance.correct', v_mark.student_id,
          jsonb_build_object('class_id', p_class_id, 'class', v_class.name, 'date', p_date,
                             'from', null, 'to', v_mark.mark, 'note', v_mark.note));
      end if;
    elsif v_old.mark is distinct from v_mark.mark or v_old.note is distinct from v_mark.note then
      update public.attendance_marks set mark = v_mark.mark, note = v_mark.note,
        updated_by = (select auth.uid()), updated_at = now()
      where session_id = v_session.id and student_id = v_mark.student_id;
      v_changed := v_changed + 1;
      perform private.audit('attendance.correct', v_mark.student_id,
        jsonb_build_object('class_id', p_class_id, 'class', v_class.name, 'date', p_date,
                           'from', v_old.mark, 'to', v_mark.mark, 'note_from', v_old.note, 'note_to', v_mark.note));
    end if;
  end loop;

  select jsonb_object_agg(mark, n) into v_counts
  from (select am.mark, count(*) as n from public.attendance_marks am where am.session_id = v_session.id group by am.mark) c;
  if not v_existed then
    perform private.audit('attendance.take', null,
      jsonb_build_object('class', v_class.name, 'date', p_date, 'counts', v_counts),
      null, null, 'class', p_class_id::text);
  end if;
  return jsonb_build_object('session_id', v_session.id, 'first_time', not v_existed, 'changed', v_changed,
                            'counts', coalesce(v_counts, '{}'::jsonb));
end;
$$;

revoke all on function public.save_attendance(uuid, date, jsonb) from public, anon;
grant execute on function public.save_attendance(uuid, date, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Lists (security_invoker: the caller's RLS applies, so salary is empty for plain admins)
-- ---------------------------------------------------------------------------
create view public.teacher_list
with (security_invoker = true)
as
select
  t.id,
  t.first_name,
  t.last_name,
  t.first_name || ' ' || t.last_name as full_name,
  t.gender,
  t.phone,
  t.email,
  t.languages,
  t.joined_on,
  t.employment_type,
  t.status,
  t.left_on,
  coalesce(tc.course_ids, '{}') as course_ids,
  tc.courses_label,
  coalesce(cl.class_count, 0) as class_count,
  coalesce(cl.student_count, 0) as student_count,
  sal.amount as salary,
  sal.effective_from as salary_since,
  lower(concat_ws(' ', t.first_name, t.last_name, t.first_name || t.last_name, t.email,
    regexp_replace(coalesce(t.phone, ''), '\D', '', 'g'))) as search_text
from public.teachers t
left join lateral (
  select
    array_agg(distinct x.course_id) as course_ids,
    string_agg(c.name || coalesce(' · ' || tr.name, ''), ', ' order by c.sort_order, tr.sort_order) as courses_label
  from public.teacher_courses x
  join public.courses c on c.id = x.course_id
  left join public.tracks tr on tr.id = x.track_id
  where x.teacher_id = t.id
) tc on true
left join lateral (
  select
    count(distinct c.id)::integer as class_count,
    count(distinct cs.student_id)::integer as student_count
  from public.classes c
  left join public.class_students cs on cs.class_id = c.id and cs.left_on is null
  where c.teacher_id = t.id and c.status = 'active'
) cl on true
left join lateral (
  select s.amount, s.effective_from
  from public.teacher_salaries s
  where s.teacher_id = t.id and s.effective_from <= private.seoul_today()
  order by s.effective_from desc, s.id desc
  limit 1
) sal on true;

create view public.class_list
with (security_invoker = true)
as
select
  c.id,
  c.name,
  c.course_id,
  co.name as course_name,
  c.track_id,
  tr.name as track_name,
  c.teacher_id,
  t.first_name || ' ' || t.last_name as teacher_name,
  t.gender as teacher_gender,
  c.room_id,
  r.name as room_name,
  c.capacity,
  c.status,
  c.note,
  coalesce(m.members, 0) as members,
  coalesce(sl.slots, '[]'::jsonb) as slots,
  lower(concat_ws(' ', c.name, co.name, tr.name, t.first_name, t.last_name, r.name)) as search_text
from public.classes c
join public.courses co on co.id = c.course_id
left join public.tracks tr on tr.id = c.track_id
left join public.teachers t on t.id = c.teacher_id
left join public.rooms r on r.id = c.room_id
left join lateral (
  select count(*)::integer as members from public.class_students cs where cs.class_id = c.id and cs.left_on is null
) m on true
left join lateral (
  select jsonb_agg(jsonb_build_object('day', s.day, 'starts_at', to_char(s.starts_at, 'HH24:MI'),
                                      'ends_at', to_char(s.ends_at, 'HH24:MI'))
                   order by array_position(enum_range(null::public.weekday), s.day), s.starts_at) as slots
  from public.class_slots s where s.class_id = c.id
) sl on true;

-- Weekly timetable (spec 7.2): one row per slot of an active class, with clash flags.
create view public.routine_slots
with (security_invoker = true)
as
select
  s.id,
  s.class_id,
  c.name as class_name,
  s.day,
  to_char(s.starts_at, 'HH24:MI') as starts_at,
  to_char(s.ends_at, 'HH24:MI') as ends_at,
  c.course_id,
  co.name as course_name,
  tr.name as track_name,
  c.teacher_id,
  t.first_name || ' ' || t.last_name as teacher_name,
  c.room_id,
  r.name as room_name,
  coalesce(m.members, 0) as members,
  c.capacity,
  exists (
    select 1 from public.class_slots o join public.classes oc on oc.id = o.class_id
    where oc.status = 'active' and oc.id <> c.id and c.teacher_id is not null and oc.teacher_id = c.teacher_id
      and o.day = s.day and o.starts_at < s.ends_at and s.starts_at < o.ends_at
  ) as teacher_clash,
  exists (
    select 1 from public.class_slots o join public.classes oc on oc.id = o.class_id
    where oc.status = 'active' and oc.id <> c.id and c.room_id is not null and oc.room_id = c.room_id
      and o.day = s.day and o.starts_at < s.ends_at and s.starts_at < o.ends_at
  ) as room_clash
from public.class_slots s
join public.classes c on c.id = s.class_id and c.status = 'active'
join public.courses co on co.id = c.course_id
left join public.tracks tr on tr.id = c.track_id
left join public.teachers t on t.id = c.teacher_id
left join public.rooms r on r.id = c.room_id
left join lateral (
  select count(*)::integer as members from public.class_students cs where cs.class_id = c.id and cs.left_on is null
) m on true;

-- Class members over time, with the student's name and enrollment details.
create view public.class_roster
with (security_invoker = true)
as
select
  cs.id,
  cs.class_id,
  cs.enrollment_id,
  cs.student_id,
  s.student_no,
  s.first_name || ' ' || s.last_name as student_name,
  s.gender,
  s.status as student_status,
  s.archived_at,
  cs.joined_on,
  cs.left_on,
  e.preferred_days,
  e.teacher_pref,
  e.track_id,
  tr.name as track_name
from public.class_students cs
join public.students s on s.id = cs.student_id
join public.enrollments e on e.id = cs.enrollment_id
left join public.tracks tr on tr.id = e.track_id;

-- Every mark with its class, course and student, for records, exports and the profile.
create view public.attendance_records
with (security_invoker = true)
as
select
  a.session_id,
  se.session_date,
  se.class_id,
  c.name as class_name,
  c.course_id,
  co.name as course_name,
  a.student_id,
  s.student_no,
  s.first_name || ' ' || s.last_name as student_name,
  a.mark,
  a.note,
  a.updated_at
from public.attendance_marks a
join public.attendance_sessions se on se.id = a.session_id
join public.classes c on c.id = se.class_id
join public.courses co on co.id = c.course_id
join public.students s on s.id = a.student_id;

-- Current run of absences per student and class (spec 7.3). Excused marks are skipped:
-- they neither count nor break the run. Present or Late ends it.
create view public.absence_streaks
with (security_invoker = true)
as
with ordered as (
  select
    se.class_id,
    a.student_id,
    se.session_date,
    a.mark,
    count(*) filter (where a.mark <> 'absent')
      over (partition by se.class_id, a.student_id order by se.session_date desc
            rows between unbounded preceding and current row) as breaks
  from public.attendance_marks a
  join public.attendance_sessions se on se.id = a.session_id
  where a.mark <> 'excused'
)
select
  o.class_id,
  c.name as class_name,
  o.student_id,
  s.student_no,
  s.first_name || ' ' || s.last_name as student_name,
  s.phone,
  s.guardian_name,
  count(*)::integer as absences_in_a_row,
  min(o.session_date) as since,
  max(o.session_date) as last_absent
from ordered o
join public.classes c on c.id = o.class_id
join public.students s on s.id = o.student_id
where o.breaks = 0 and o.mark = 'absent'
  and s.archived_at is null
  and exists (select 1 from public.class_students cs
              where cs.class_id = o.class_id and cs.student_id = o.student_id and cs.left_on is null)
group by o.class_id, c.name, o.student_id, s.student_no, s.first_name, s.last_name, s.phone, s.guardian_name;

revoke all on public.teacher_list, public.class_list, public.routine_slots, public.class_roster,
  public.attendance_records, public.absence_streaks from anon;
grant select on public.teacher_list, public.class_list, public.routine_slots, public.class_roster,
  public.attendance_records, public.absence_streaks to authenticated;
