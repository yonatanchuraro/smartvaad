-- SmartVaad – 03 Row Level Security + grants.
-- Principle: the browser talks to Postgres as role "authenticated"; every row it can read is decided
-- here. Business writes (issues, payments, votes…) are only possible through the RPC functions.

alter table organizations  enable row level security;
alter table buildings      enable row level security;
alter table units          enable row level security;
alter table profiles       enable row level security;
alter table memberships    enable row level security;
alter table issues         enable row level security;
alter table issue_events   enable row level security;
alter table payments       enable row level security;
alter table transactions   enable row level security;
alter table polls          enable row level security;
alter table poll_options   enable row level security;
alter table poll_votes     enable row level security;
alter table announcements  enable row level security;
alter table notifications  enable row level security;

-- ---- grants: start from nothing, add only what the client needs
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public, app to authenticated;

-- service_role (Edge Functions / admin scripts) bypasses RLS but still needs table privileges
-- when "Grant API access to new tables automatically" is turned off in the Supabase project.
grant usage on schema public, app to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on all functions in schema app to service_role;

grant select on organizations, buildings, units, profiles, memberships, issues, issue_events, payments,
                transactions, polls, poll_options, poll_votes, announcements, notifications to authenticated;
grant update (name)                         on organizations  to authenticated;
grant insert, update, delete                on buildings, units to authenticated;
grant update (full_name, phone)             on profiles       to authenticated;
grant update (active, title), delete        on memberships    to authenticated;
grant insert, delete                        on transactions   to authenticated;       -- manual expenses only (see policies)
grant update (closed), delete               on polls          to authenticated;
grant insert, update, delete                on announcements  to authenticated;
grant update (read)                         on notifications  to authenticated;

-- ---- policies
create policy org_select on organizations for select to authenticated
  using (exists (select 1 from memberships m where m.org_id = organizations.id and m.user_id = auth.uid() and m.active));
create policy org_update on organizations for update to authenticated
  using (app.is_org_admin(id)) with check (app.is_org_admin(id));

create policy buildings_select on buildings for select to authenticated using (app.in_building(id));
create policy buildings_insert on buildings for insert to authenticated with check (app.is_org_admin(org_id));
create policy buildings_update on buildings for update to authenticated using (app.is_org_admin(org_id)) with check (app.is_org_admin(org_id));
create policy buildings_delete on buildings for delete to authenticated using (app.is_org_admin(org_id));

create policy units_select on units for select to authenticated using (app.in_building(building_id));
create policy units_insert on units for insert to authenticated with check (app.can_manage(building_id));
create policy units_update on units for update to authenticated using (app.can_manage(building_id)) with check (app.can_manage(building_id));
create policy units_delete on units for delete to authenticated using (app.can_manage(building_id));

create policy profiles_select on profiles for select to authenticated using (app.can_see_profile(id));
create policy profiles_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy memberships_select on memberships for select to authenticated
  using (user_id = auth.uid() or app.can_admin_membership(role, org_id, building_id));
create policy memberships_update on memberships for update to authenticated
  using (app.can_admin_membership(role, org_id, building_id)) with check (app.can_admin_membership(role, org_id, building_id));
create policy memberships_delete on memberships for delete to authenticated
  using (app.can_admin_membership(role, org_id, building_id));
-- INSERT of memberships / auth users: only via the admin Edge Function (service role).

-- Maintenance staff only see their own tasks plus the open pool.
create policy issues_select on issues for select to authenticated using (
  app.can_manage(building_id) or app.is_tenant_in(building_id)
  or (app.is_maint_in(building_id) and (assigned_to = auth.uid() or (assigned_to is null and status = 'open'))));

create policy issue_events_select on issue_events for select to authenticated
  using (exists (select 1 from issues i where i.id = issue_events.issue_id));

create policy payments_select on payments for select to authenticated
  using (app.can_manage(building_id) or unit_id in (select app.my_units(building_id)));

create policy tx_select on transactions for select to authenticated using (app.can_manage(building_id) or app.is_tenant_in(building_id));
create policy tx_insert on transactions for insert to authenticated
  with check (app.can_manage(building_id) and type = 'expense' and issue_id is null and payment_id is null and created_by = auth.uid());
create policy tx_delete on transactions for delete to authenticated
  using (app.can_manage(building_id) and issue_id is null and payment_id is null);

create policy polls_select on polls for select to authenticated using (app.can_manage(building_id) or app.is_tenant_in(building_id));
create policy polls_update on polls for update to authenticated using (app.can_manage(building_id)) with check (app.can_manage(building_id));
create policy polls_delete on polls for delete to authenticated using (app.can_manage(building_id));
create policy poll_options_select on poll_options for select to authenticated using (exists (select 1 from polls p where p.id = poll_options.poll_id));
-- Secret ballot: a tenant sees only their own apartment's vote; results come from poll_results().
create policy poll_votes_select on poll_votes for select to authenticated using (
  exists (select 1 from polls p where p.id = poll_votes.poll_id and poll_votes.unit_id in (select app.my_units(p.building_id))));

create policy ann_select on announcements for select to authenticated using (app.in_building(building_id));
create policy ann_insert on announcements for insert to authenticated with check (app.can_manage(building_id) and author = auth.uid());
create policy ann_update on announcements for update to authenticated using (app.can_manage(building_id)) with check (app.can_manage(building_id));
create policy ann_delete on announcements for delete to authenticated using (app.can_manage(building_id));

create policy notif_select on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---- function execution: signed-in users only (RPCs enforce their own checks)
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, n.nspname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- ---- realtime (Supabase): live notifications and issue updates across devices
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table notifications, issues, announcements;
  end if;
end $$;
