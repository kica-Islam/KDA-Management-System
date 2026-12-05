-- Phase 4b: dashboard, reports, notifications, evening job, settings
-- (Enrollment Form, Notifications, Backup). Spec 10, 11, 12.3 and 13.
--
-- New enum values are only used inside plpgsql bodies (checked when they run,
-- never when this migration creates them).

alter type public.notification_kind add value if not exists 'absence_streak';
alter type public.notification_kind add value if not exists 'attendance_missing';
alter type public.notification_kind add value if not exists 'daily_summary';
alter type public.notification_kind add value if not exists 'unpaid_month';
alter type public.notification_kind add value if not exists 'backup';

-- ---------------------------------------------------------------------------
-- Notifications for Super Admins only (backup results, spec 11.2)
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column audience text not null default 'admins' check (audience in ('admins', 'super_admin'));

drop policy "Admins read notifications" on public.notifications;
create policy "Admins read notifications" on public.notifications
  for select to authenticated
  using ((select private.is_admin()) and (audience = 'admins' or (select private.is_super_admin())));

create or replace function public.unread_notification_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_admin() then (
    select count(*)::integer from public.notifications n
    where (n.audience = 'admins' or private.is_super_admin())
      and not exists (
        select 1 from public.notification_reads r
        where r.notification_id = n.id and r.profile_id = (select auth.uid())
      )
  ) else 0 end;
$$;

create or replace function public.mark_notifications_read(p_ids uuid[])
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
  where (p_ids is null or n.id = any (p_ids))
    and (n.audience = 'admins' or private.is_super_admin())
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings → Notifications: which events go in-app and by email (spec 13)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values ('notifications', jsonb_build_object(
  'absence_threshold', 3,
  'unpaid_family_email', false,
  'birthday_adult', 'Assalamu alaikum {name}! Happy birthday from everyone at {school}. May Allah bless your new year with good health, beneficial knowledge and happiness.',
  'birthday_child', 'Assalamu alaikum {guardian}! Happy birthday to {name}, who turns {age} today. Everyone at {school} wishes {name} a blessed year full of learning and joy. May Allah protect and guide {name} always.',
  'events', jsonb_build_object(
    'applications', jsonb_build_object('in_app', true, 'email', true),
    'money_actions', jsonb_build_object('in_app', true, 'email', false),
    'unpaid_month', jsonb_build_object('in_app', true, 'email', false),
    'absence_streak', jsonb_build_object('in_app', true, 'email', false),
    'attendance_missing', jsonb_build_object('in_app', true, 'email', false),
    'daily_summary', jsonb_build_object('in_app', true, 'email', true),
    'backup', jsonb_build_object('in_app', true, 'email', true))))
on conflict (key) do update set value = excluded.value || public.settings.value;

-- The settings event a notification kind belongs to; null = always shown
-- (second course needs a decision; bill runs and imports are system notes).
create function private.notification_event(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_kind
    when 'new_enrollment' then 'applications'
    when 'needs_review' then 'applications'
    when 'reenrollment' then 'applications'
    when 'billing_stopped' then 'money_actions'
    when 'scholarship_ended' then 'money_actions'
    when 'month_waived' then 'money_actions'
    when 'refund' then 'money_actions'
    when 'unpaid_month' then 'unpaid_month'
    when 'absence_streak' then 'absence_streak'
    when 'attendance_missing' then 'attendance_missing'
    when 'daily_summary' then 'daily_summary'
    when 'backup' then 'backup'
  end;
$$;

-- Is a channel ('in_app' or 'email') on for an event? A missing setting uses p_default.
create function private.channel_on(p_event text, p_channel text, p_default boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_event is null then true else coalesce(
    (select (s.value -> 'events' -> p_event ->> p_channel)::boolean from public.settings s where s.key = 'notifications'),
    p_default) end;
$$;

-- Same signature as before; now skips the in-app note when its event is off.
-- Notes that ask for a decision (action_state) are always created.
create or replace function private.notify(
  p_kind public.notification_kind,
  p_title text,
  p_body text,
  p_student_id uuid,
  p_enrollment_id uuid,
  p_data jsonb default '{}'::jsonb,
  p_action_state text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_action_state is null and not private.channel_on(private.notification_event(p_kind::text), 'in_app', true) then
    return null;
  end if;
  insert into public.notifications (kind, title, body, student_id, enrollment_id, data, action_state)
  values (p_kind, left(p_title, 300), left(p_body, 2000), p_student_id, p_enrollment_id,
          coalesce(p_data, '{}'::jsonb), p_action_state)
  returning id into v_id;
  return v_id;
end;
$$;

-- In-app note from a scheduled job (kind as text: the new enum values).
create function private.notify_job(
  p_kind text,
  p_title text,
  p_body text,
  p_student_id uuid,
  p_data jsonb,
  p_audience text default 'admins'
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.channel_on(private.notification_event(p_kind), 'in_app', true) then
    return null;
  end if;
  insert into public.notifications (kind, title, body, student_id, data, audience)
  values (p_kind::public.notification_kind, left(p_title, 300), left(p_body, 2000), p_student_id,
          coalesce(p_data, '{}'::jsonb), p_audience)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Alerts already raised by the evening job, so each is raised once:
-- one per absence streak, per unpaid month, per day for missing attendance
-- and for the daily summary. Read-only for admins.
-- ---------------------------------------------------------------------------
create table public.job_alerts (
  key text primary key check (char_length(key) between 1 and 200),
  kind text not null check (char_length(kind) between 1 and 40),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index job_alerts_created_idx on public.job_alerts (created_at desc);

alter table public.job_alerts enable row level security;
create policy "Admins read job alerts" on public.job_alerts
  for select to authenticated using ((select private.is_admin()));
revoke all on public.job_alerts from anon;
revoke insert, update, delete, truncate on public.job_alerts from authenticated;
grant select on public.job_alerts to authenticated;

create function private.won(p_amount bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_amount < 0 then '-₩' else '₩' end || to_char(abs(p_amount), 'FM999,999,999,990');
$$;

-- ---------------------------------------------------------------------------
-- The evening job (21:00 Seoul, spec 7.3 and 11.2). Safe to run again: each
-- alert is raised once (job_alerts). Returns what is new, so the server can
-- email the admins (and, if switched on, the families of unpaid months).
-- Server key only.
-- ---------------------------------------------------------------------------
create function public.run_evening_job(p_today date default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := coalesce(p_today, private.seoul_today());
  v_month date := date_trunc('month', coalesce(p_today, private.seoul_today()))::date;
  v_day public.weekday := private.weekday_of(coalesce(p_today, private.seoul_today()));
  v_settings jsonb := coalesce((select s.value from public.settings s where s.key = 'notifications'), '{}'::jsonb);
  v_threshold integer := least(greatest(coalesce((v_settings ->> 'absence_threshold')::integer, 3), 2), 20);
  v_reminder integer := coalesce((private.billing_setting('unpaid_reminder_days') #>> '{}')::integer, 7);
  v_bill_day integer := private.bill_day();
  v_missing jsonb;
  v_missing_new boolean := false;
  v_absences jsonb := '[]'::jsonb;
  v_unpaid jsonb := '[]'::jsonb;
  v_summary jsonb;
  v_summary_new boolean := false;
  v_quiet boolean;
  v_body text;
  v_n integer;
  r record;
begin
  -- 1. Classes on today's routine, with students, and no attendance taken.
  select coalesce(jsonb_agg(jsonb_build_object('class_id', x.id, 'class', x.name, 'starts_at', x.starts_at)
                            order by x.starts_at, x.name), '[]'::jsonb)
  into v_missing
  from (
    select c.id, c.name, to_char(min(s.starts_at), 'HH24:MI') as starts_at
    from public.classes c
    join public.class_slots s on s.class_id = c.id and s.day = v_day
    where c.status = 'active'
      and not exists (select 1 from public.attendance_sessions a where a.class_id = c.id and a.session_date = v_today)
      and exists (select 1 from public.class_students cs
                  where cs.class_id = c.id and cs.joined_on <= v_today and (cs.left_on is null or cs.left_on >= v_today))
    group by c.id, c.name
  ) x;
  if jsonb_array_length(v_missing) > 0 then
    insert into public.job_alerts (key, kind, data)
    values ('attendance_missing:' || v_today, 'attendance_missing', jsonb_build_object('date', v_today, 'classes', v_missing))
    on conflict do nothing;
    get diagnostics v_n = row_count;
    v_missing_new := v_n > 0;
    if v_missing_new then
      perform private.notify_job('attendance_missing',
        'Attendance not taken today for ' || jsonb_array_length(v_missing)
          || case when jsonb_array_length(v_missing) = 1 then ' class' else ' classes' end,
        (select string_agg((c ->> 'class') || ' (' || (c ->> 'starts_at') || ')', ', ')
         from jsonb_array_elements(v_missing) c),
        null, jsonb_build_object('date', v_today, 'classes', v_missing));
    end if;
  end if;

  -- 2. A run of absences reached the threshold: raised once per run (class, student, first day).
  for r in
    select a.class_id, a.class_name, a.student_id, a.student_no, a.student_name, a.phone, a.guardian_name,
           a.absences_in_a_row, a.since, a.last_absent
    from public.absence_streaks a
    where a.absences_in_a_row >= v_threshold
    order by a.absences_in_a_row desc, a.student_name
  loop
    insert into public.job_alerts (key, kind, data)
    values ('absence:' || r.class_id || ':' || r.student_id || ':' || r.since, 'absence_streak',
            jsonb_build_object('class_id', r.class_id, 'student_id', r.student_id, 'count', r.absences_in_a_row))
    on conflict do nothing;
    get diagnostics v_n = row_count;
    continue when v_n = 0;
    perform private.notify_job('absence_streak',
      r.student_name || ' was absent ' || r.absences_in_a_row || ' classes in a row in ' || r.class_name,
      'Absent since ' || to_char(r.since, 'FMDD Mon YYYY') || '. Call the family.',
      r.student_id,
      jsonb_build_object('class_id', r.class_id, 'count', r.absences_in_a_row, 'since', r.since));
    v_absences := v_absences || jsonb_build_array(jsonb_build_object(
      'student_id', r.student_id, 'student_no', r.student_no, 'student', r.student_name,
      'class', r.class_name, 'count', r.absences_in_a_row, 'since', r.since, 'phone', r.phone,
      'guardian', r.guardian_name));
  end loop;

  -- 3. Months still unpaid once the reminder days after the bill day have passed (spec 11.2).
  for r in
    select b.id, b.student_id, b.bill_month, b.balance, s.student_no, s.email, s.guardian_name,
           s.first_name || ' ' || s.last_name as student_name
    from public.bill_summary b
    join public.students s on s.id = b.student_id
    where b.balance > 0
      and b.status in ('unpaid', 'partly_paid')
      and b.bill_month + (v_bill_day - 1) + v_reminder < v_today
    order by b.bill_month, s.first_name, s.last_name
  loop
    insert into public.job_alerts (key, kind, data)
    values ('unpaid:' || r.id, 'unpaid_month', jsonb_build_object('bill_id', r.id, 'balance', r.balance))
    on conflict do nothing;
    get diagnostics v_n = row_count;
    continue when v_n = 0;
    v_unpaid := v_unpaid || jsonb_build_array(jsonb_build_object(
      'bill_id', r.id, 'student_id', r.student_id, 'student_no', r.student_no, 'student', r.student_name,
      'month', r.bill_month, 'balance', r.balance, 'email', r.email, 'guardian', r.guardian_name));
  end loop;
  if jsonb_array_length(v_unpaid) > 0 then
    select string_agg((u ->> 'student') || ' — ' || to_char((u ->> 'month')::date, 'FMMonth YYYY') || ' '
                      || private.won((u ->> 'balance')::bigint), '; ')
    into v_body
    from (select u from jsonb_array_elements(v_unpaid) u limit 8) t;
    if jsonb_array_length(v_unpaid) > 8 then
      v_body := v_body || '; and ' || (jsonb_array_length(v_unpaid) - 8) || ' more';
    end if;
    perform private.notify_job('unpaid_month',
      jsonb_array_length(v_unpaid)
        || case when jsonb_array_length(v_unpaid) = 1 then ' month is' else ' months are' end
        || ' still unpaid ' || v_reminder || ' days after the bill day',
      v_body, null, jsonb_build_object('count', jsonb_array_length(v_unpaid)));
  end if;

  -- 4. Daily summary: counts only, no personal details (spec 11.2).
  v_summary := jsonb_build_object(
    'date', v_today,
    'new_24h', (select count(*) from public.students s where s.registered_at > now() - interval '24 hours'),
    'new_month', (select count(*) from public.students s
                  where (s.registered_at at time zone 'Asia/Seoul')::date between v_month and v_today),
    'pending', (select count(*) from public.students s where s.archived_at is null and s.status = 'pending'),
    'review', (select count(*) from public.students s where s.archived_at is null and s.status = 'pending_review'),
    'payments_today', (select count(*) from public.payments p
                       where p.voided_at is null and p.kind = 'payment' and p.paid_on = v_today),
    'collected_today', (select coalesce(sum(p.amount), 0) from public.payments p
                        where p.voided_at is null and p.paid_on = v_today),
    'collected_month', (select coalesce(sum(p.amount), 0) from public.payments p
                        where p.voided_at is null and p.paid_on between v_month and v_today),
    'outstanding', (select coalesce(sum(b.balance), 0) from public.bill_summary b where b.balance > 0),
    'attendance_missing', jsonb_array_length(v_missing),
    'absence_alerts', jsonb_array_length(v_absences),
    'unpaid_alerts', jsonb_array_length(v_unpaid));
  v_quiet := (v_summary ->> 'new_24h')::integer = 0 and (v_summary ->> 'payments_today')::integer = 0;
  v_summary := v_summary || jsonb_build_object('quiet', v_quiet);

  insert into public.job_alerts (key, kind, data)
  values ('summary:' || v_today, 'daily_summary', v_summary)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  v_summary_new := v_n > 0;
  if v_summary_new then
    perform private.notify_job('daily_summary',
      'Daily summary · ' || to_char(v_today, 'FMDD Mon YYYY'),
      case when v_quiet then 'A quiet day — nothing came in. ' else
        (v_summary ->> 'new_24h') || ' new registration' || case when (v_summary ->> 'new_24h') = '1' then '' else 's' end
        || ' · ' || (v_summary ->> 'payments_today') || ' payment' || case when (v_summary ->> 'payments_today') = '1' then '' else 's' end
        || ', ' || private.won((v_summary ->> 'collected_today')::bigint) || ' collected today. ' end
      || 'This month: ' || (v_summary ->> 'new_month') || ' registrations, '
      || private.won((v_summary ->> 'collected_month')::bigint) || ' collected. Awaiting review: '
      || ((v_summary ->> 'pending')::integer + (v_summary ->> 'review')::integer)
      || '. Outstanding: ' || private.won((v_summary ->> 'outstanding')::bigint) || '.',
      null, v_summary);
  end if;

  perform private.audit('job.evening', null,
    jsonb_build_object('date', v_today, 'attendance_missing', jsonb_array_length(v_missing),
                       'absence_alerts', jsonb_array_length(v_absences), 'unpaid_alerts', jsonb_array_length(v_unpaid),
                       'summary', v_summary_new),
    null, null, 'job', 'evening');

  return jsonb_build_object(
    'date', v_today,
    'attendance_missing', jsonb_build_object('new', v_missing_new, 'classes', v_missing),
    'absences', v_absences,
    'unpaid', v_unpaid,
    'summary', v_summary || jsonb_build_object('new', v_summary_new),
    'email', jsonb_build_object(
      'attendance_missing', private.channel_on('attendance_missing', 'email', false),
      'absence_streak', private.channel_on('absence_streak', 'email', false),
      'unpaid_month', private.channel_on('unpaid_month', 'email', false),
      'unpaid_family', coalesce((v_settings ->> 'unpaid_family_email')::boolean, false),
      'daily_summary', private.channel_on('daily_summary', 'email', true)));
end;
$$;
revoke all on function public.run_evening_job(date) from public, anon, authenticated;
grant execute on function public.run_evening_job(date) to service_role;

-- ---------------------------------------------------------------------------
-- Backup results from the Google Apps Script (spec 11.2, 13). Keeps the sheet
-- link, tells Super Admins about every failure and about a success after a
-- failure (or the first one). Server key only.
-- ---------------------------------------------------------------------------
create function public.record_backup_result(p jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_status text := p ->> 'status';
  v_message text := left(nullif(btrim(p ->> 'message'), ''), 500);
  v_title text;
begin
  if v_status is null or v_status not in ('success', 'error') then
    raise exception 'Unknown backup status.' using errcode = '22023';
  end if;
  select s.value into v_old from public.settings s where s.key = 'backup' for update;
  update public.settings set value = coalesce(v_old, '{}'::jsonb) || jsonb_build_object(
    'last_run_at', now(), 'status', v_status, 'message', v_message,
    'tables', case when jsonb_typeof(p -> 'tables') = 'object' then p -> 'tables' end)
  where key = 'backup';

  if v_status = 'error' then
    v_title := 'Backup failed';
  elsif coalesce(v_old ->> 'status', '') = 'error' then
    v_title := 'Backup is working again';
  elsif v_old ->> 'status' is null then
    v_title := 'First backup to the Google Sheet succeeded';
  end if;
  if v_title is not null then
    perform private.notify_job('backup', v_title,
      coalesce(v_message, case when v_status = 'success' then 'Every table was copied to the Google Sheet.' end),
      null, jsonb_build_object('status', v_status), 'super_admin');
  end if;
  return jsonb_build_object('title', v_title, 'status', v_status, 'message', v_message,
                            'email', v_title is not null and private.channel_on('backup', 'email', true));
end;
$$;
revoke all on function public.record_backup_result(jsonb) from public, anon, authenticated;
grant execute on function public.record_backup_result(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Settings saves: Super Admin only, audited with the old and new values
-- ---------------------------------------------------------------------------
create function public.update_notification_settings(p jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_threshold integer := (p ->> 'absence_threshold')::integer;
  v_adult text := btrim(coalesce(p ->> 'birthday_adult', ''));
  v_child text := btrim(coalesce(p ->> 'birthday_child', ''));
  v_events jsonb;
  v_old jsonb;
  v_new jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change notification settings.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if v_threshold is null or v_threshold not between 2 and 20 then
    raise exception 'The absence alert must be between 2 and 20 classes in a row.' using errcode = '22023';
  end if;
  if char_length(v_adult) not between 1 and 600 or char_length(v_child) not between 1 and 600 then
    raise exception 'Write both birthday messages (up to 600 characters each).' using errcode = '22023';
  end if;
  if coalesce(jsonb_typeof(p -> 'events'), '') <> 'object' then
    raise exception 'Choose the channels for each event.' using errcode = '22023';
  end if;
  -- Only known events; money actions have no email; anything else is dropped.
  select jsonb_object_agg(e, jsonb_build_object(
           'in_app', coalesce((p -> 'events' -> e ->> 'in_app')::boolean, true),
           'email', case when e = 'money_actions' then false
                         else coalesce((p -> 'events' -> e ->> 'email')::boolean, false) end))
  into v_events
  from unnest(array['applications', 'money_actions', 'unpaid_month', 'absence_streak', 'attendance_missing',
                    'daily_summary', 'backup']) e;

  select s.value into v_old from public.settings s where s.key = 'notifications' for update;
  v_new := coalesce(v_old, '{}'::jsonb) || jsonb_build_object(
    'absence_threshold', v_threshold,
    'unpaid_family_email', coalesce((p ->> 'unpaid_family_email')::boolean, false),
    'birthday_adult', v_adult,
    'birthday_child', v_child,
    'events', v_events);
  update public.settings set value = v_new, updated_by = (select auth.uid()) where key = 'notifications';
  perform private.audit('settings.notifications_update', null,
    jsonb_build_object('was', v_old, 'now', v_new), null, null, 'setting', 'notifications');
end;
$$;
revoke all on function public.update_notification_settings(jsonb) from public, anon;
grant execute on function public.update_notification_settings(jsonb) to authenticated;

create function public.update_enrollment_form_settings(p jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_intro text := btrim(coalesce(p ->> 'intro', ''));
  v_callout text := btrim(coalesce(p ->> 'scholarship_callout', ''));
  v_success text := btrim(coalesce(p ->> 'success_message', ''));
  v_open boolean := (p ->> 'open')::boolean;
  v_old jsonb;
  v_new jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change the enrollment form.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if v_open is null then
    raise exception 'Choose whether the form is open.' using errcode = '22023';
  end if;
  if char_length(v_intro) not between 1 and 1500 then
    raise exception 'Write the introduction (up to 1,500 characters).' using errcode = '22023';
  end if;
  if char_length(v_callout) > 800 then
    raise exception 'Keep the scholarship text to 800 characters or fewer.' using errcode = '22023';
  end if;
  if char_length(v_success) not between 1 and 600 then
    raise exception 'Write the success message (up to 600 characters).' using errcode = '22023';
  end if;
  select s.value into v_old from public.settings s where s.key = 'enrollment_form' for update;
  v_new := coalesce(v_old, '{}'::jsonb) || jsonb_build_object(
    'open', v_open, 'intro', v_intro, 'scholarship_callout', v_callout, 'success_message', v_success);
  insert into public.settings (key, value, updated_by) values ('enrollment_form', v_new, (select auth.uid()))
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by;
  perform private.audit('settings.enrollment_form_update', null,
    jsonb_build_object('was', v_old, 'now', v_new), null, null, 'setting', 'enrollment_form');
end;
$$;
revoke all on function public.update_enrollment_form_settings(jsonb) from public, anon;
grant execute on function public.update_enrollment_form_settings(jsonb) to authenticated;

create function public.update_backup_settings(p jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(btrim(coalesce(p ->> 'sheet_url', '')), '');
  v_old jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can change the backup settings.' using errcode = '42501';
  end if;
  perform private.mark_rpc();
  if v_url is not null and (char_length(v_url) > 300 or v_url !~ '^https://docs\.google\.com/spreadsheets/d/[A-Za-z0-9_-]+') then
    raise exception 'Paste the Google Sheet link (https://docs.google.com/spreadsheets/d/…).' using errcode = '22023';
  end if;
  select s.value into v_old from public.settings s where s.key = 'backup' for update;
  update public.settings set value = coalesce(v_old, '{}'::jsonb) || jsonb_build_object('sheet_url', v_url),
    updated_by = (select auth.uid())
  where key = 'backup';
  perform private.audit('settings.backup_update', null,
    jsonb_build_object('was', v_old -> 'sheet_url', 'now', v_url), null, null, 'setting', 'backup');
end;
$$;
revoke all on function public.update_backup_settings(jsonb) from public, anon;
grant execute on function public.update_backup_settings(jsonb) to authenticated;

-- "Back up now" (Super Admin) is logged before the server calls the script.
create function public.log_backup_request()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_super_admin() then
    raise exception 'Only a Super Admin can start a backup.' using errcode = '42501';
  end if;
  perform private.audit('backup.requested', null, '{}'::jsonb, null, null, 'setting', 'backup');
end;
$$;
revoke all on function public.log_backup_request() from public, anon;
grant execute on function public.log_backup_request() to authenticated;

-- ---------------------------------------------------------------------------
-- Collected by course (dashboard, spec 12.3). Payments are kept per month, not
-- per line, so each payment is split over its month's charged lines in
-- proportion; the largest line takes the rounding, so totals match exactly.
-- Admission fees and transport are their own rows. RLS applies.
-- ---------------------------------------------------------------------------
create function public.collected_by_course(p_from date, p_to date)
returns table (label text, course_id uuid, sort_order integer, amount bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with alloc as (
    select a.id, a.bill_id, a.amount::bigint as amount
    from public.payment_allocations a
    join public.payments p on p.id = a.payment_id
    where p.voided_at is null and p.paid_on between p_from and p_to
  ),
  lines as (
    select l.bill_id, l.kind, l.course_id, l.amount::bigint as amount,
           sum(l.amount) over (partition by l.bill_id) as bill_total,
           row_number() over (partition by l.bill_id order by l.amount desc, l.id) as rn
    from public.bill_lines l
    where l.waived_at is null and l.amount > 0 and l.bill_id in (select bill_id from alloc)
  ),
  shares as (
    select a.id as alloc_id, a.amount as alloc_amount, x.kind, x.course_id, x.rn,
           trunc(a.amount::numeric * x.amount / x.bill_total)::bigint as share
    from alloc a
    join lines x on x.bill_id = a.bill_id
  ),
  fixed as (
    select s.kind, s.course_id,
           s.share + case when s.rn = 1 then s.alloc_amount - sum(s.share) over (partition by s.alloc_id) else 0 end as amount
    from shares s
  ),
  grouped as (
    select case when f.kind = 'course' then c.name when f.kind = 'admission' then 'Admission fees' else 'Transport' end as label,
           case when f.kind = 'course' then f.course_id end as course_id,
           case when f.kind = 'course' then c.sort_order when f.kind = 'admission' then 1000 else 1001 end as sort_order,
           sum(f.amount)::bigint as amount
    from fixed f
    left join public.courses c on c.id = f.course_id
    group by 1, 2, 3
    union all
    select 'Other', null::uuid, 1002, sum(a.amount)::bigint
    from alloc a
    where not exists (select 1 from lines x where x.bill_id = a.bill_id)
    having coalesce(sum(a.amount), 0) <> 0
  )
  select g.label, g.course_id, g.sort_order, g.amount from grouped g where g.amount <> 0 order by g.sort_order, g.label;
$$;
revoke all on function public.collected_by_course(date, date) from public, anon;
grant execute on function public.collected_by_course(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard figures in one round trip (spec 12.3). RLS applies (invoker).
-- ---------------------------------------------------------------------------
create function public.dashboard_stats()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select private.seoul_today() as d, date_trunc('month', private.seoul_today())::date as m,
           date_trunc('week', private.seoul_today())::date as w
  ),
  live as (select * from public.students s where s.archived_at is null),
  marks as (
    select a.mark
    from public.attendance_marks a
    join public.attendance_sessions se on se.id = a.session_id
    where se.session_date between (select m from t) and (select d from t)
  ),
  open_enrollments as (
    select c.name as course, c.sort_order as course_sort, tr.name as track, tr.sort_order as track_sort
    from public.enrollments e
    join live s on s.id = e.student_id and s.status = 'enrolled'
    join public.courses c on c.id = e.course_id
    left join public.tracks tr on tr.id = e.track_id
    where private.enrollment_is_open(e.start_month, e.end_month)
  )
  select jsonb_build_object(
    'today', (select d from t),
    'active_students', (select count(*) from live where status = 'enrolled'),
    'pending', (select count(*) from live where status = 'pending'),
    'review', (select count(*) from live where status = 'pending_review'),
    'teachers', (select count(*) from public.teachers x where x.status = 'active'),
    'collected_month', (select coalesce(sum(p.amount), 0) from public.payments p
                        where p.voided_at is null and p.paid_on between (select m from t) and (select d from t)),
    'payments_month', (select count(*) from public.payments p
                       where p.voided_at is null and p.kind = 'payment' and p.paid_on between (select m from t) and (select d from t)),
    'outstanding', (select coalesce(sum(b.balance), 0) from public.bill_summary b where b.balance > 0),
    'owing_students', (select count(distinct b.student_id) from public.bill_summary b where b.balance > 0),
    'marks', (select jsonb_build_object(
                'present', count(*) filter (where mark = 'present'),
                'absent', count(*) filter (where mark = 'absent'),
                'late', count(*) filter (where mark = 'late'),
                'excused', count(*) filter (where mark = 'excused')) from marks),
    'kits', (select count(*) from public.enrollments e join live s on s.id = e.student_id
             where s.status <> 'cancelled' and e.admission_status in ('due', 'billed', 'waived')
               and (e.books_given_on is null or e.bag_given_on is null)),
    'transport_not_set', (select count(*) from public.student_billing sb
                          where sb.transport_fee_not_set and sb.status = 'enrolled' and sb.archived_at is null),
    'statuses', (select coalesce(jsonb_object_agg(x.status, x.n), '{}'::jsonb)
                 from (select status::text as status, count(*) as n from live group by status) x),
    'courses', (select coalesce(jsonb_agg(jsonb_build_object('course', x.course, 'track', x.track, 'count', x.n)
                                          order by x.course_sort, x.track_sort nulls last), '[]'::jsonb)
                from (select course, course_sort, track, track_sort, count(*) as n from open_enrollments
                      group by course, course_sort, track, track_sort) x),
    'weeks', (select jsonb_agg(jsonb_build_object('week', w.start, 'count', (
                select count(*) from public.students s
                where (s.registered_at at time zone 'Asia/Seoul')::date >= w.start
                  and (s.registered_at at time zone 'Asia/Seoul')::date < w.start + 7)) order by w.start)
              from (select ((select w from t) - 7 * k) as start from generate_series(0, 5) k) w),
    'referrals', (select coalesce(jsonb_object_agg(x.referral, x.n), '{}'::jsonb)
                  from (select coalesce(referral::text, 'not_given') as referral, count(*) as n
                        from live where created_via = 'website' group by 1) x),
    'created_via', (select coalesce(jsonb_object_agg(x.via, x.n), '{}'::jsonb)
                    from (select created_via::text as via, count(*) as n from live group by 1) x)
  );
$$;
revoke all on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;
