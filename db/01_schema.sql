-- SmartVaad – 01 schema (PostgreSQL / Supabase)
-- Multi-tenant model: organizations (management company OR house committee) -> buildings -> units.
-- Run order: 01_schema, 02_functions, 03_rls, 04_seed (demo only), 05_storage (Supabase only).

create extension if not exists pgcrypto;

create type org_type       as enum ('management_company', 'committee');
create type app_role       as enum ('org_admin', 'building_manager', 'maintenance', 'tenant');
create type issue_category as enum ('elevator', 'plumbing', 'electric', 'cleaning', 'gardening');
create type issue_status   as enum ('open', 'assigned', 'in_progress', 'done');
create type urgency_level  as enum ('low', 'medium', 'high');
create type payment_status as enum ('paid', 'late', 'pending');
create type tx_type        as enum ('income', 'expense');
create type notif_type     as enum ('new_issue');

create table organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(btrim(name)) > 0),
  type       org_type not null,
  created_at timestamptz not null default now()
);

create table buildings (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizations(id) on delete cascade,
  name       text not null check (length(btrim(name)) > 0),
  address    text,
  city       text,
  created_at timestamptz not null default now()
);

create table units (
  id             uuid primary key default gen_random_uuid(),
  building_id    uuid not null references buildings(id) on delete cascade,
  number         int  not null check (number > 0),
  floor          int  not null default 0,
  monthly_fee    numeric(10,2) not null default 0 check (monthly_fee >= 0),
  resident_name  text,          -- label kept by the manager; not every resident has an account
  resident_phone text,
  unique (building_id, number)
);

-- One profile per auth user (created by trigger on auth.users).
create table profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  phone      text,
  email      text,
  created_at timestamptz not null default now()
);

-- Who can do what, where:
--   org_admin         org-wide (building_id null)        – management-company manager / committee chair
--   building_manager  one building                       – building manager inside a company
--   maintenance       org-wide (null) or one building    – technician / vendor
--   tenant            one building + one unit
create table memberships (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  org_id      uuid not null references organizations(id) on delete cascade,
  building_id uuid references buildings(id) on delete cascade,
  unit_id     uuid references units(id) on delete cascade,
  role        app_role not null,
  title       text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint tenant_has_unit        check ((role = 'tenant') = (unit_id is not null)),
  constraint tenant_has_building    check (role <> 'tenant' or building_id is not null),
  constraint manager_has_building   check (role <> 'building_manager' or building_id is not null),
  constraint admin_is_org_wide      check (role <> 'org_admin' or (building_id is null and unit_id is null))
);
create unique index memberships_unique on memberships
  (user_id, org_id, role, coalesce(building_id, '00000000-0000-0000-0000-000000000000'), coalesce(unit_id, '00000000-0000-0000-0000-000000000000'));
create index memberships_user_idx on memberships (user_id) where active;
create index memberships_org_idx  on memberships (org_id);

create table issues (
  id            uuid primary key default gen_random_uuid(),
  building_id   uuid not null references buildings(id) on delete cascade,
  title         text not null check (length(btrim(title)) > 0),
  description   text not null default '',
  category      issue_category not null,
  location      text not null default '',
  urgency       urgency_level,                 -- set by the manager only; null = not prioritized yet
  status        issue_status not null default 'open',
  image_path    text,                          -- Supabase Storage object path
  reported_by   uuid references profiles(id) on delete set null,
  reporter_name text not null default '',
  unit_id       uuid references units(id) on delete set null,
  assigned_to   uuid references profiles(id) on delete set null,
  assigned_name text,
  tech_notes    text not null default '',
  cost          numeric(10,2) check (cost is null or cost >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index issues_building_status_idx on issues (building_id, status);
create index issues_assigned_idx on issues (assigned_to);

create table issue_events (
  id         uuid primary key default gen_random_uuid(),
  issue_id   uuid not null references issues(id) on delete cascade,
  text       text not null,
  actor      uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index issue_events_issue_idx on issue_events (issue_id, created_at);

create table payments (
  id          uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  unit_id     uuid not null references units(id) on delete cascade,
  month       date not null check (month = date_trunc('month', month)::date),
  amount      numeric(10,2) not null check (amount >= 0),
  status      payment_status not null default 'pending',
  paid_at     timestamptz,
  reminded_at timestamptz,
  unique (unit_id, month)
);
create index payments_building_month_idx on payments (building_id, month);

create table transactions (
  id          uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  type        tx_type not null,
  category    text not null,
  amount      numeric(12,2) not null check (amount > 0),
  occurred_on date not null default current_date,
  description text not null default '',
  issue_id    uuid references issues(id) on delete cascade,
  payment_id  uuid references payments(id) on delete set null,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index transactions_one_per_issue   on transactions (issue_id)   where issue_id is not null;
create unique index transactions_one_per_payment on transactions (payment_id) where payment_id is not null;
create index transactions_building_date_idx on transactions (building_id, occurred_on);

create table polls (
  id          uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  title       text not null check (length(btrim(title)) > 0),
  description text not null default '',
  ends_at     timestamptz not null,
  closed      boolean not null default false,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table poll_options (
  id       uuid primary key default gen_random_uuid(),
  poll_id  uuid not null references polls(id) on delete cascade,
  text     text not null check (length(btrim(text)) > 0),
  position int  not null,
  unique (poll_id, id),
  unique (poll_id, position)
);

-- Primary key (poll, unit) = one vote per apartment, enforced by the database.
create table poll_votes (
  poll_id    uuid not null references polls(id) on delete cascade,
  unit_id    uuid not null references units(id) on delete cascade,
  option_id  uuid not null,
  voted_by   uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (poll_id, unit_id),
  foreign key (poll_id, option_id) references poll_options (poll_id, id) on delete cascade
);

create table announcements (
  id          uuid primary key default gen_random_uuid(),
  building_id uuid not null references buildings(id) on delete cascade,
  title       text not null check (length(btrim(title)) > 0),
  body        text not null,
  pinned      boolean not null default false,
  urgent      boolean not null default false,
  author      uuid references profiles(id) on delete set null,
  author_name text not null default '',
  created_at  timestamptz not null default now()
);
create index announcements_building_idx on announcements (building_id, pinned desc, created_at desc);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  building_id uuid references buildings(id) on delete cascade,
  type        notif_type not null,
  issue_id    uuid references issues(id) on delete cascade,
  text        text not null,
  read        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, read, created_at desc);
