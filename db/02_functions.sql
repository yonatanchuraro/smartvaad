-- SmartVaad – 02 helpers, triggers and RPC functions.
-- All writes that need business rules go through these SECURITY DEFINER functions;
-- the client has no direct INSERT/UPDATE rights on those tables (see 03_rls.sql).

create schema if not exists app;

-- ---------------------------------------------------------------- authorization helpers
create or replace function app.building_org(b uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select org_id from buildings where id = b $$;

create or replace function app.is_org_admin(o uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from memberships m where m.user_id = auth.uid() and m.active and m.org_id = o and m.role = 'org_admin') $$;

-- Org admin of the building's organization, or manager of that building.
create or replace function app.can_manage(b uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from memberships m
     where m.user_id = auth.uid() and m.active
       and ((m.role = 'org_admin' and m.org_id = (select org_id from buildings where id = b))
         or (m.role = 'building_manager' and m.building_id = b))) $$;

create or replace function app.is_tenant_in(b uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from memberships m where m.user_id = auth.uid() and m.active and m.role = 'tenant' and m.building_id = b) $$;

create or replace function app.is_maint_in(b uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from memberships m
     where m.user_id = auth.uid() and m.active and m.role = 'maintenance'
       and m.org_id = (select org_id from buildings where id = b)
       and (m.building_id is null or m.building_id = b)) $$;

create or replace function app.in_building(b uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select app.can_manage(b) or app.is_tenant_in(b) or app.is_maint_in(b) $$;

create or replace function app.my_units(b uuid) returns setof uuid
language sql stable security definer set search_path = public as
$$ select unit_id from memberships where user_id = auth.uid() and active and role = 'tenant' and building_id = b $$;

-- May the caller see another user's profile? (managers see the people in their scope)
create or replace function app.can_see_profile(p uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select p = auth.uid() or exists (
     select 1 from memberships mine
     join memberships theirs on theirs.org_id = mine.org_id and theirs.user_id = p
     where mine.user_id = auth.uid() and mine.active
       and (mine.role = 'org_admin'
         or (mine.role = 'building_manager' and (theirs.building_id = mine.building_id or theirs.building_id is null)))) $$;

-- May the caller modify this membership row (activate / deactivate / delete)?
create or replace function app.can_admin_membership(r app_role, o uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select app.is_org_admin(o) or (r in ('tenant', 'maintenance') and b is not null and app.can_manage(b)) $$;

-- ---------------------------------------------------------------- triggers
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.raw_user_meta_data ->> 'phone', new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger issues_touch before update on issues for each row execute function public.touch_updated_at();

-- Memberships must stay inside their own organization / building.
create or replace function public.check_membership_scope() returns trigger
language plpgsql as $$
begin
  if new.building_id is not null and (select org_id from buildings where id = new.building_id) <> new.org_id then
    raise exception 'הבניין אינו שייך לארגון';
  end if;
  if new.unit_id is not null and (select building_id from units where id = new.unit_id) is distinct from new.building_id then
    raise exception 'הדירה אינה שייכת לבניין';
  end if;
  return new;
end $$;
create trigger memberships_scope before insert or update on memberships for each row execute function public.check_membership_scope();

create or replace function public.payment_set_building() returns trigger
language plpgsql as $$
begin
  new.building_id = (select building_id from units where id = new.unit_id);
  return new;
end $$;
create trigger payments_building before insert on payments for each row execute function public.payment_set_building();

-- New issue -> notify every manager of that building (the manager prioritizes, not the tenant).
create or replace function public.notify_new_issue() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, building_id, type, issue_id, text)
  select distinct m.user_id, new.building_id, 'new_issue'::notif_type, new.id, 'תקלה חדשה: ' || new.title
  from memberships m
  where m.active
    and ((m.role = 'org_admin' and m.org_id = (select org_id from buildings where id = new.building_id))
      or (m.role = 'building_manager' and m.building_id = new.building_id))
    and m.user_id is distinct from new.reported_by;
  return new;
end $$;
create trigger issues_notify after insert on issues for each row execute function public.notify_new_issue();

-- ---------------------------------------------------------------- internal helpers
create or replace function app.add_event(p_issue uuid, p_text text) returns void
language sql security definer set search_path = public as
$$ insert into issue_events (issue_id, text, actor) values (p_issue, p_text, auth.uid()) $$;

create or replace function app.my_name() returns text
language sql stable security definer set search_path = public as
$$ select full_name from profiles where id = auth.uid() $$;

create or replace function app.urgency_he(u urgency_level) returns text language sql immutable as
$$ select case u when 'low' then 'נמוכה' when 'medium' then 'בינונית' else 'גבוהה' end $$;

create or replace function app.status_he(s issue_status) returns text language sql immutable as
$$ select case s when 'open' then 'פתוח' when 'assigned' then 'שויך לאחזקה' when 'in_progress' then 'בטיפול' else 'הושלם' end $$;

-- ---------------------------------------------------------------- onboarding
create or replace function public.create_organization(p_name text, p_type org_type, p_building_name text, p_address text default null, p_city text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_b uuid;
begin
  if auth.uid() is null then raise exception 'נדרשת התחברות'; end if;
  insert into organizations (name, type) values (btrim(p_name), p_type) returning id into v_org;
  insert into buildings (org_id, name, address, city) values (v_org, btrim(p_building_name), p_address, p_city) returning id into v_b;
  insert into memberships (user_id, org_id, role, title)
  values (auth.uid(), v_org, 'org_admin', case p_type when 'committee' then 'יו"ר הוועד' else 'מנהל חברה' end);
  return v_org;
end $$;

-- ---------------------------------------------------------------- issues
create or replace function public.report_issue(p_building uuid, p_title text, p_description text, p_category issue_category, p_location text, p_image_path text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_unit uuid;
begin
  if not (app.is_tenant_in(p_building) or app.can_manage(p_building)) then raise exception 'אין הרשאה לדווח על תקלה בבניין זה'; end if;
  if btrim(coalesce(p_title, '')) = '' then raise exception 'נדרשת כותרת'; end if;
  select u into v_unit from app.my_units(p_building) u limit 1;
  insert into issues (building_id, title, description, category, location, image_path, reported_by, reporter_name, unit_id)
  values (p_building, btrim(p_title), coalesce(p_description, ''), p_category, coalesce(p_location, ''), p_image_path, auth.uid(), app.my_name(), v_unit)
  returning id into v_id;
  insert into issue_events (issue_id, text, actor) values (v_id, 'התקלה נפתחה', auth.uid());
  return v_id;
end $$;

create or replace function public.set_urgency(p_issue uuid, p_urgency urgency_level) returns void
language plpgsql security definer set search_path = public as $$
declare v issues;
begin
  select * into v from issues where id = p_issue for update;
  if not found or not app.can_manage(v.building_id) then raise exception 'אין הרשאה'; end if;
  update issues set urgency = p_urgency where id = p_issue;
  perform app.add_event(p_issue, 'המנהל קבע רמת דחיפות: ' || app.urgency_he(p_urgency));
  update notifications set read = true where issue_id = p_issue;
end $$;

create or replace function public.assign_issue(p_issue uuid, p_worker uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v issues; v_name text;
begin
  select * into v from issues where id = p_issue for update;
  if not found or not app.can_manage(v.building_id) then raise exception 'אין הרשאה'; end if;
  if v.status = 'done' then raise exception 'התקלה כבר הושלמה'; end if;
  select p.full_name into v_name from profiles p join memberships m on m.user_id = p.id
   where p.id = p_worker and m.active and m.role = 'maintenance'
     and m.org_id = app.building_org(v.building_id) and (m.building_id is null or m.building_id = v.building_id) limit 1;
  if v_name is null then raise exception 'העובד אינו איש אחזקה פעיל בארגון'; end if;
  update issues set assigned_to = p_worker, assigned_name = v_name, status = case when status = 'open' then 'assigned' else status end where id = p_issue;
  perform app.add_event(p_issue, 'שויכה ל' || v_name);
end $$;

create or replace function public.unassign_issue(p_issue uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v issues;
begin
  select * into v from issues where id = p_issue for update;
  if not found or not app.can_manage(v.building_id) then raise exception 'אין הרשאה'; end if;
  if v.status = 'done' or v.assigned_to is null then return; end if;
  update issues set assigned_to = null, assigned_name = null, status = 'open' where id = p_issue;
  perform app.add_event(p_issue, 'השיוך בוטל – התקלה חזרה למאגר הפתוחות');
end $$;

-- Atomic: only one worker can win an open, unassigned issue.
create or replace function public.claim_issue(p_issue uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_b uuid; v_rows int;
begin
  select building_id into v_b from issues where id = p_issue;
  if v_b is null or not app.is_maint_in(v_b) then raise exception 'אין הרשאה'; end if;
  update issues set assigned_to = auth.uid(), assigned_name = app.my_name(), status = 'assigned'
   where id = p_issue and assigned_to is null and status = 'open';
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return false; end if;
  perform app.add_event(p_issue, 'נלקחה לטיפול על ידי ' || app.my_name());
  return true;
end $$;

create or replace function public.update_issue_work(p_issue uuid, p_status issue_status, p_notes text, p_cost numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare v issues;
begin
  select * into v from issues where id = p_issue for update;
  if not found or v.assigned_to is distinct from auth.uid() then raise exception 'התקלה אינה משויכת אליך'; end if;
  if p_status = 'open' then raise exception 'סטטוס לא חוקי'; end if;
  if p_status = 'done' and btrim(coalesce(p_notes, '')) = '' then raise exception 'יש להוסיף הערת סיום'; end if;
  if p_cost is not null and p_cost < 0 then raise exception 'עלות לא תקינה'; end if;

  update issues set status = p_status, tech_notes = coalesce(p_notes, ''), cost = nullif(p_cost, 0) where id = p_issue;
  if v.status <> p_status then perform app.add_event(p_issue, 'הסטטוס עודכן ל"' || app.status_he(p_status) || '"'); end if;

  -- Keep the ledger in sync: exactly one expense per issue.
  delete from transactions where issue_id = p_issue;
  if coalesce(p_cost, 0) > 0 then
    insert into transactions (building_id, type, category, amount, description, issue_id, created_by)
    values (v.building_id, 'expense', 'תיקונים', p_cost, 'תיקון: ' || v.title, p_issue, auth.uid());
    perform app.add_event(p_issue, 'עלות תיקון נרשמה: ₪' || p_cost::text);
  end if;
end $$;

-- Manager deletes an issue. The recorded repair cost stays in the ledger (detached from the issue).
-- Returns the photo path so the client can remove the file from Storage.
create or replace function public.delete_issue(p_issue uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v issues;
begin
  select * into v from issues where id = p_issue for update;
  if not found or not app.can_manage(v.building_id) then raise exception 'אין הרשאה'; end if;
  update transactions set issue_id = null where issue_id = p_issue;
  delete from issues where id = p_issue;
  return v.image_path;
end $$;

-- ---------------------------------------------------------------- finance
create or replace function public.generate_month_payments(p_building uuid, p_month date default date_trunc('month', current_date)::date) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not app.can_manage(p_building) then raise exception 'אין הרשאה'; end if;
  insert into payments (building_id, unit_id, month, amount)
  select p_building, u.id, date_trunc('month', p_month)::date, u.monthly_fee from units u where u.building_id = p_building
  on conflict (unit_id, month) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Pending payments become "late" 10 days after the start of their month.
create or replace function public.refresh_late_payments(p_building uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not app.can_manage(p_building) then raise exception 'אין הרשאה'; end if;
  update payments set status = 'late' where building_id = p_building and status = 'pending' and current_date > month + 10;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function app.settle_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v payments;
begin
  select * into v from payments where id = p_payment for update;
  if not found or v.status = 'paid' then return; end if;
  update payments set status = 'paid', paid_at = now() where id = p_payment;
  insert into transactions (building_id, type, category, amount, description, payment_id, created_by)
  values (v.building_id, 'income', 'ועד חודשי', v.amount, 'ועד בית – גבייה חודשית', p_payment, auth.uid());
end $$;

create or replace function public.mark_paid(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  select building_id into b from payments where id = p_payment;
  if b is null or not app.can_manage(b) then raise exception 'אין הרשאה'; end if;
  perform app.settle_payment(p_payment);
end $$;

-- Tenant "pay now" (payment gateway simulation until a real provider is connected).
create or replace function public.pay_my_fee(p_unit uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_b uuid; v_pay uuid; v_fee numeric;
begin
  select building_id, monthly_fee into v_b, v_fee from units where id = p_unit;
  if v_b is null or p_unit not in (select app.my_units(v_b)) then raise exception 'אין הרשאה'; end if;
  insert into payments (building_id, unit_id, month, amount) values (v_b, p_unit, date_trunc('month', current_date)::date, v_fee)
  on conflict (unit_id, month) do nothing;
  select id into v_pay from payments where unit_id = p_unit and month = date_trunc('month', current_date)::date;
  perform app.settle_payment(v_pay);
end $$;

create or replace function public.send_reminder(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  select building_id into b from payments where id = p_payment;
  if b is null or not app.can_manage(b) then raise exception 'אין הרשאה'; end if;
  update payments set reminded_at = now() where id = p_payment and status <> 'paid';
end $$;

-- Aggregate only – tenants never see other apartments' payment rows.
create or replace function public.collection_stats(p_building uuid, p_month date default date_trunc('month', current_date)::date)
returns table (units int, total numeric, paid numeric, paid_units int, late_units int, pending_units int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (app.can_manage(p_building) or app.is_tenant_in(p_building)) then raise exception 'אין הרשאה'; end if;
  return query
    select count(*)::int, coalesce(sum(amount), 0), coalesce(sum(amount) filter (where status = 'paid'), 0),
           (count(*) filter (where status = 'paid'))::int, (count(*) filter (where status = 'late'))::int, (count(*) filter (where status = 'pending'))::int
    from payments where building_id = p_building and month = date_trunc('month', p_month)::date;
end $$;

-- ---------------------------------------------------------------- polls
create or replace function public.create_poll(p_building uuid, p_title text, p_description text, p_options text[], p_ends_at timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; i int; opts text[];
begin
  if not app.can_manage(p_building) then raise exception 'אין הרשאה'; end if;
  select array_agg(btrim(o)) into opts from unnest(p_options) o where btrim(o) <> '';
  if coalesce(array_length(opts, 1), 0) < 2 then raise exception 'נדרשות לפחות שתי אפשרויות'; end if;
  insert into polls (building_id, title, description, ends_at, created_by) values (p_building, btrim(p_title), coalesce(p_description, ''), p_ends_at, auth.uid()) returning id into v;
  for i in 1 .. array_length(opts, 1) loop
    insert into poll_options (poll_id, text, position) values (v, opts[i], i);
  end loop;
  return v;
end $$;

create or replace function public.cast_vote(p_poll uuid, p_unit uuid, p_option uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v polls;
begin
  select * into v from polls where id = p_poll;
  if not found or p_unit not in (select app.my_units(v.building_id)) then raise exception 'אין הרשאה להצביע'; end if;
  if v.closed or v.ends_at < now() then raise exception 'ההצבעה הסתיימה'; end if;
  begin
    insert into poll_votes (poll_id, unit_id, option_id, voted_by) values (p_poll, p_unit, p_option, auth.uid());
  exception when unique_violation then
    raise exception 'דירה זו כבר הצביעה בסקר הזה';
  end;
end $$;

create or replace function public.poll_results(p_poll uuid) returns table (option_id uuid, votes bigint)
language plpgsql stable security definer set search_path = public as $$
declare b uuid;
begin
  select building_id into b from polls where id = p_poll;
  if b is null or not (app.can_manage(b) or app.is_tenant_in(b)) then raise exception 'אין הרשאה'; end if;
  return query select o.id, count(v.unit_id) from poll_options o left join poll_votes v on v.option_id = o.id and v.poll_id = o.poll_id where o.poll_id = p_poll group by o.id, o.position order by o.position;
end $$;

-- ---------------------------------------------------------------- management-company portfolio
create or replace function public.portfolio_summary(p_org uuid)
returns table (building_id uuid, building_name text, units int, open_issues int, unprioritized int, collection_pct int, balance numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.is_org_admin(p_org) then raise exception 'אין הרשאה'; end if;
  return query
    select b.id, b.name,
      (select count(*)::int from units u where u.building_id = b.id),
      (select count(*)::int from issues i where i.building_id = b.id and i.status <> 'done'),
      (select count(*)::int from issues i where i.building_id = b.id and i.status <> 'done' and i.urgency is null),
      (select coalesce(round(100 * sum(p.amount) filter (where p.status = 'paid') / nullif(sum(p.amount), 0)), 0)::int
         from payments p where p.building_id = b.id and p.month = date_trunc('month', current_date)::date),
      (select coalesce(sum(case t.type when 'income' then t.amount else -t.amount end), 0) from transactions t where t.building_id = b.id)
    from buildings b where b.org_id = p_org order by b.name;
end $$;
