create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('user', 'staff', 'admin');
  end if;

  if not exists (select 1 from pg_type where typname = 'scam_type') then
    create type public.scam_type as enum ('Phishing', 'Investment', 'Fake Seller', 'Identity Theft', 'Other');
  end if;

  if not exists (select 1 from pg_type where typname = 'priority_level') then
    create type public.priority_level as enum ('low', 'medium', 'high');
  end if;

  if not exists (select 1 from pg_type where typname = 'report_status') then
    create type public.report_status as enum ('submitted', 'verified', 'forwarded', 'under_investigation', 'resolved');
  end if;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.generate_tracking_code()
returns text
language plpgsql
as $$
declare
  candidate text;
begin
  loop
    candidate := '#CS-' || to_char(timezone('utc', now()), 'YYMM') || '-' || lpad((floor(random() * 1000))::int::text, 3, '0');
    exit when not exists (select 1 from public.reports where tracking_code = candidate);
  end loop;

  return candidate;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  mobile text not null default '',
  barangay text not null default 'Barangay 123',
  role public.app_role not null default 'user',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  tag text not null,
  audience text not null default 'all' check (audience in ('all', 'user', 'staff', 'admin')),
  is_published boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique default public.generate_tracking_code(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_staff_id uuid references public.profiles(id) on delete set null,
  title text not null,
  type public.scam_type not null,
  description text not null,
  reporter_name text not null,
  reporter_email text not null,
  barangay text not null,
  priority public.priority_level not null default 'medium',
  status public.report_status not null default 'submitted',
  occurred_at timestamptz not null default timezone('utc', now()),
  verified_at timestamptz,
  forwarded_at timestamptz,
  resolved_at timestamptz,
  assigned_staff_name text,
  investigator_assigned boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.report_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  sender_role public.app_role not null,
  body text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text,
  actor_role public.app_role,
  event_type text not null,
  title text not null,
  detail text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.report_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  path text not null unique,
  file_name text not null,
  content_type text not null,
  created_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists reports_set_updated_at on public.reports;
create trigger reports_set_updated_at
before update on public.reports
for each row
execute function public.set_updated_at();

create or replace function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function private.current_user_barangay()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select barangay from public.profiles where id = auth.uid()
$$;

create or replace function private.can_access_report(report_user_id uuid, report_barangay text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() = report_user_id
    or private.current_app_role() = 'admin'
    or (private.current_app_role() = 'staff' and private.current_user_barangay() = report_barangay)
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, mobile, barangay, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', 'New User'),
    coalesce(new.raw_user_meta_data ->> 'mobile', ''),
    coalesce(new.raw_user_meta_data ->> 'barangay', 'Barangay 123'),
    'user'
  )
  on conflict (id) do update
  set
    email = excluded.email,
    full_name = excluded.full_name,
    mobile = excluded.mobile,
    barangay = excluded.barangay;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

create or replace function public.append_report_timeline_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  active_actor_id uuid;
  active_actor_name text;
  active_actor_role public.app_role;
begin
  active_actor_id := auth.uid();
  active_actor_name := coalesce((select full_name from public.profiles where id = active_actor_id), new.assigned_staff_name, new.reporter_name);
  active_actor_role := coalesce(private.current_app_role(), 'user');

  if tg_op = 'INSERT' then
    insert into public.report_events (
      report_id,
      actor_id,
      actor_name,
      actor_role,
      event_type,
      title,
      detail
    )
    values (
      new.id,
      new.user_id,
      new.reporter_name,
      'user',
      'submitted',
      'Report Submitted',
      'Your report was received and queued for initial barangay review.'
    );

    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'verified' then
      insert into public.report_events (report_id, actor_id, actor_name, actor_role, event_type, title, detail)
      values (
        new.id,
        active_actor_id,
        active_actor_name,
        active_actor_role,
        'verified',
        'Verified by Barangay',
        coalesce(new.assigned_staff_name, 'Barangay Staff') || ' verified the report for escalation review.'
      );
    elsif new.status = 'forwarded' then
      insert into public.report_events (report_id, actor_id, actor_name, actor_role, event_type, title, detail)
      values (
        new.id,
        active_actor_id,
        active_actor_name,
        active_actor_role,
        'forwarded',
        'Forwarded to ACG',
        'The report was endorsed to the Anti-Cybercrime Group for national-level review.'
      );
    elsif new.status = 'under_investigation' then
      insert into public.report_events (report_id, actor_id, actor_name, actor_role, event_type, title, detail)
      values (
        new.id,
        active_actor_id,
        active_actor_name,
        active_actor_role,
        'assigned',
        'Investigator Assigned',
        'An ACG investigator was assigned to continue the case review.'
      );
    elsif new.status = 'resolved' then
      insert into public.report_events (report_id, actor_id, actor_name, actor_role, event_type, title, detail)
      values (
        new.id,
        active_actor_id,
        active_actor_name,
        active_actor_role,
        'resolved',
        'Case Resolution',
        'The case was marked resolved. Keep the tracking code and evidence for future reference.'
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists reports_append_timeline_event on public.reports;
create trigger reports_append_timeline_event
after insert or update on public.reports
for each row
execute function public.append_report_timeline_event();

alter table public.profiles enable row level security;
alter table public.announcements enable row level security;
alter table public.reports enable row level security;
alter table public.report_messages enable row level security;
alter table public.report_events enable row level security;
alter table public.report_evidence enable row level security;

drop policy if exists "Profiles are readable by the owner or privileged staff" on public.profiles;
create policy "Profiles are readable by the owner or privileged staff"
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or private.current_app_role() in ('staff', 'admin')
);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (
  id = auth.uid()
  and role = (select role from public.profiles where id = auth.uid())
);

drop policy if exists "Announcements are readable by authenticated users" on public.announcements;
create policy "Announcements are readable by authenticated users"
on public.announcements
for select
to authenticated
using (
  is_published = true
  and (audience = 'all' or audience = private.current_app_role()::text)
);

drop policy if exists "Users can read accessible reports" on public.reports;
create policy "Users can read accessible reports"
on public.reports
for select
to authenticated
using (private.can_access_report(user_id, barangay));

drop policy if exists "Community users can create reports" on public.reports;
create policy "Community users can create reports"
on public.reports
for insert
to authenticated
with check (
  private.current_app_role() = 'user'
  and user_id = auth.uid()
  and reporter_email = (select email from public.profiles where id = auth.uid())
);

drop policy if exists "Staff can update barangay reports" on public.reports;
create policy "Staff can update barangay reports"
on public.reports
for update
to authenticated
using (
  private.current_app_role() = 'staff'
  and barangay = private.current_user_barangay()
)
with check (
  private.current_app_role() = 'staff'
  and barangay = private.current_user_barangay()
);

drop policy if exists "Admins can update any report" on public.reports;
create policy "Admins can update any report"
on public.reports
for update
to authenticated
using (public.current_app_role() = 'admin')
with check (private.current_app_role() = 'admin');

drop policy if exists "Users can read accessible messages" on public.report_messages;
create policy "Users can read accessible messages"
on public.report_messages
for select
to authenticated
using (
  exists (
    select 1
    from public.reports
    where reports.id = report_messages.report_id
      and private.can_access_report(reports.user_id, reports.barangay)
  )
);

drop policy if exists "Users can send messages on accessible reports" on public.report_messages;
create policy "Users can send messages on accessible reports"
on public.report_messages
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1
    from public.reports
    where reports.id = report_messages.report_id
      and private.can_access_report(reports.user_id, reports.barangay)
  )
);

drop policy if exists "Users can read accessible timeline events" on public.report_events;
create policy "Users can read accessible timeline events"
on public.report_events
for select
to authenticated
using (
  exists (
    select 1
    from public.reports
    where reports.id = report_events.report_id
      and private.can_access_report(reports.user_id, reports.barangay)
  )
);

drop policy if exists "Users can read accessible evidence metadata" on public.report_evidence;
create policy "Users can read accessible evidence metadata"
on public.report_evidence
for select
to authenticated
using (
  exists (
    select 1
    from public.reports
    where reports.id = report_evidence.report_id
      and private.can_access_report(reports.user_id, reports.barangay)
  )
);

drop policy if exists "Users can insert evidence metadata for their own reports" on public.report_evidence;
create policy "Users can insert evidence metadata for their own reports"
on public.report_evidence
for insert
to authenticated
with check (
  uploaded_by = auth.uid()
  and exists (
    select 1
    from public.reports
    where reports.id = report_evidence.report_id
      and reports.user_id = auth.uid()
  )
);

insert into storage.buckets (id, name, public)
values ('report-evidence', 'report-evidence', false)
on conflict (id) do nothing;

drop policy if exists "Evidence uploads are allowed for owned reports" on storage.objects;
create policy "Evidence uploads are allowed for owned reports"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'report-evidence'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1
    from public.reports
    where reports.id::text = (storage.foldername(name))[1]
      and reports.user_id = auth.uid()
  )
);

drop policy if exists "Evidence downloads are allowed for accessible reports" on storage.objects;
create policy "Evidence downloads are allowed for accessible reports"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'report-evidence'
  and exists (
    select 1
    from public.reports
    where reports.id::text = (storage.foldername(name))[1]
      and private.can_access_report(reports.user_id, reports.barangay)
  )
);

grant usage on schema public to anon, authenticated;
grant usage on schema private to anon, authenticated;

grant execute on function private.current_app_role() to anon, authenticated;
grant execute on function private.current_user_barangay() to anon, authenticated;
grant execute on function private.can_access_report(uuid, text) to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.announcements to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, insert on public.report_messages to authenticated;
grant select on public.report_events to authenticated;
grant select, insert on public.report_evidence to authenticated;

insert into public.announcements (title, body, tag, audience)
select
  seed.title,
  seed.body,
  seed.tag,
  seed.audience
from (
  values
    (
      'Spoofed e-wallet alerts reported this week',
      'Ignore urgent account warnings that ask you to tap a link immediately. Use the official app instead of the message link.',
      'Awareness Update',
      'all'
    ),
    (
      'Barangay cyber help desk open every Friday',
      'Residents can ask for help reviewing suspicious texts, online shops, and impersonation attempts before sending any money.',
      'Community Tip',
      'user'
    ),
    (
      'Investment scam advisory released by ACG',
      'Be cautious of guaranteed returns, fake endorsements, and group chats that pressure you to invest on the same day.',
      'National Alert',
      'all'
    )
) as seed(title, body, tag, audience)
where not exists (
  select 1
  from public.announcements
  where announcements.title = seed.title
);
