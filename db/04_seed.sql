-- SmartVaad – 04 DEMO data (never run on a production project).
-- Two organizations:
--   A) "ועד בית הרצל 14"  (committee, one building, 24 units)  – the original mock data
--   B) "אופק ניהול מבנים"  (management company, two buildings)
-- Demo logins (password for all: 1234):
--   admin@vaadflow.co.il   tenant@vaadflow.co.il   tech@vaadflow.co.il        (committee)
--   manager@ofek-demo.co.il  building@ofek-demo.co.il  noam@ofek-demo.co.il  shira@ofek-demo.co.il  (company)

create or replace function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('30000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.usr(prefix text, n int) returns uuid language sql immutable as
$$ select (prefix || '0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;

-- ================= auth users (Supabase auth schema) =================
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', v.id, 'authenticated', 'authenticated', v.email,
       crypt('1234', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
       jsonb_build_object('full_name', v.name), now(), now(), '', '', '', ''
from (values
  (pg_temp.usr('a', 1), 'admin@vaadflow.co.il',   'רונית כהן'),
  (pg_temp.usr('a', 2), 'tenant@vaadflow.co.il',  'דני לוי'),
  (pg_temp.usr('a', 3), 'tech@vaadflow.co.il',    'אבי מזרחי'),
  (pg_temp.usr('a', 4), 'plumber@vaadflow.co.il', 'יוסי אברהם'),
  (pg_temp.usr('a', 5), 'electric@vaadflow.co.il','שלמה קדוש'),
  (pg_temp.usr('b', 1), 'manager@ofek-demo.co.il','מיכל אופק'),
  (pg_temp.usr('b', 2), 'building@ofek-demo.co.il','עמית ברק'),
  (pg_temp.usr('b', 3), 'noam@ofek-demo.co.il',   'נועם טכני'),
  (pg_temp.usr('b', 4), 'shira@ofek-demo.co.il',  'שירה גולן')
) v(id, email, name);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now()
from auth.users u where u.email in (
  'admin@vaadflow.co.il','tenant@vaadflow.co.il','tech@vaadflow.co.il','plumber@vaadflow.co.il','electric@vaadflow.co.il',
  'manager@ofek-demo.co.il','building@ofek-demo.co.il','noam@ofek-demo.co.il','shira@ofek-demo.co.il');

-- ================= organizations / buildings =================
insert into organizations (id, name, type) values
  ('10000000-0000-0000-0000-000000000001', 'ועד בית הרצל 14', 'committee'),
  ('10000000-0000-0000-0000-000000000002', 'אופק ניהול מבנים בע"מ', 'management_company');

insert into buildings (id, org_id, name, address, city) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'הרצל 14', 'הרצל 14', 'תל אביב'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'בן יהודה 5', 'בן יהודה 5', 'תל אביב'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'ז''בוטינסקי 8', 'ז''בוטינסקי 8', 'רמת גן');

-- ================= units =================
insert into units (id, building_id, number, floor, monthly_fee, resident_name, resident_phone)
select pg_temp.u(n), '20000000-0000-0000-0000-000000000001', n, (n - 1) / 4 + 1,
       case when (n - 1) % 6 = 5 then 250 else 200 end,
       (array['משפחת כהן','אורית שמעוני','משפחת פרידמן','יעקב אברמוב','משפחת רוזן','נעמי בן-דוד','משפחת אלון','חיים סגל',
              'משפחת גולדשטיין','ריטה פרץ','משפחת מזרחי','דני לוי','משפחת חדד','שרית אוחנה','משפחת וייס','אבי קורן',
              'משפחת נחמיאס','תמר שפירא','משפחת ביטון','אריאל דהן','משפחת פינטו','מיכל אשכנזי','משפחת טל','עופר גבאי'])[n],
       '050-' || lpad((1000000 + n * 37129)::text, 7, '0')
from generate_series(1, 24) n;

insert into units (id, building_id, number, floor, monthly_fee, resident_name)
select pg_temp.u(100 + n), '20000000-0000-0000-0000-000000000002', n, (n - 1) / 2 + 1, 300,
       (array['שירה גולן','משפחת לוי','משפחת אדרי','יעל מזור','משפחת נבו','רון שטרן'])[n]
from generate_series(1, 6) n;
insert into units (id, building_id, number, floor, monthly_fee, resident_name)
select pg_temp.u(200 + n), '20000000-0000-0000-0000-000000000003', n, (n - 1) / 2 + 1, 280,
       (array['משפחת דגן','אילן ברק','משפחת סלע','נורית חיים','משפחת אורבך','גיל מנור'])[n]
from generate_series(1, 6) n;

-- ================= memberships =================
insert into profiles (id, full_name) select id, coalesce(raw_user_meta_data ->> 'full_name', '') from auth.users on conflict (id) do nothing;

insert into memberships (user_id, org_id, building_id, unit_id, role, title) values
  (pg_temp.usr('a', 1), '10000000-0000-0000-0000-000000000001', null, null, 'org_admin', 'יו"ר הוועד'),
  (pg_temp.usr('a', 2), '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', pg_temp.u(12), 'tenant', null),
  (pg_temp.usr('a', 3), '10000000-0000-0000-0000-000000000001', null, null, 'maintenance', 'טכנאי כללי'),
  (pg_temp.usr('a', 4), '10000000-0000-0000-0000-000000000001', null, null, 'maintenance', 'אינסטלטור'),
  (pg_temp.usr('a', 5), '10000000-0000-0000-0000-000000000001', null, null, 'maintenance', 'חשמלאי'),
  (pg_temp.usr('b', 1), '10000000-0000-0000-0000-000000000002', null, null, 'org_admin', 'מנהלת חברה'),
  (pg_temp.usr('b', 2), '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', null, 'building_manager', 'מנהל בניין'),
  (pg_temp.usr('b', 3), '10000000-0000-0000-0000-000000000002', null, null, 'maintenance', 'טכנאי תחזוקה'),
  (pg_temp.usr('b', 4), '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', pg_temp.u(101), 'tenant', null);

-- ================= payments (6 months, building A) =================
with months as (select k, (date_trunc('month', current_date) - (k || ' months')::interval)::date as month from generate_series(0, 5) k)
insert into payments (unit_id, month, amount, status, paid_at)
select u.id, m.month, u.monthly_fee, s.st,
       case when s.st = 'paid' then least(m.month + (3 + (u.number - 1) % 9) * interval '1 day' + interval '10 hours', now()) end
from units u cross join months m
cross join lateral (select (case
    when m.k = 0 and (u.number - 1) % 3 = 0 then 'pending'
    when m.k = 0 and (u.number - 1) % 7 = 2 then 'late'
    when m.k = 0 and u.number = 12 then 'pending'
    when m.k = 1 and (u.number - 1) % 11 = 4 then 'late'
    else 'paid' end)::payment_status as st) s
where u.building_id = '20000000-0000-0000-0000-000000000001';

-- current month for the company buildings
insert into payments (unit_id, month, amount, status, paid_at)
select u.id, date_trunc('month', current_date)::date, u.monthly_fee,
       case when u.number % 3 = 0 then 'late'::payment_status when u.number % 2 = 0 then 'pending' else 'paid' end,
       case when u.number % 3 <> 0 and u.number % 2 <> 0 then now() - interval '5 days' end
from units u where u.building_id <> '20000000-0000-0000-0000-000000000001';

-- ================= transactions =================
insert into transactions (building_id, type, category, amount, occurred_on, description, payment_id)
select p.building_id, 'income', 'ועד חודשי', p.amount, p.paid_at::date, 'ועד בית – גבייה חודשית', p.id from payments p where p.status = 'paid';

with months as (select k, (date_trunc('month', current_date) - (k || ' months')::interval)::date as month from generate_series(0, 5) k)
insert into transactions (building_id, type, category, amount, occurred_on, description)
select '20000000-0000-0000-0000-000000000001', 'expense', e.cat, e.amt, least(m.month + (e.day - 1), current_date), e.descr
from months m cross join lateral (
  select 'חשמל' as cat, 700 + (m.k * 53) % 180 as amt, 8 as day, 'חשמל שטחים משותפים' as descr
  union all select 'ניקיון', 1100, 5, 'חברת ניקיון – שירות חודשי'
  union all select 'מעלית', 650, 12, 'חוזה שירות מעלית'
  union all select 'גינון', 400, 15, 'גנן – תחזוקה חודשית' where m.k % 2 = 0
  union all select 'תיקונים', 900 + m.k * 80, 18, 'תיקון שער חניה' where m.k % 3 = 1
  union all select 'ביטוח', 1800, 20, 'ביטוח מבנה שנתי' where m.k = 2
) e;

insert into transactions (building_id, type, category, amount, occurred_on, description)
values ('20000000-0000-0000-0000-000000000002', 'expense', 'ניקיון', 900, current_date - 12, 'חברת ניקיון'),
       ('20000000-0000-0000-0000-000000000003', 'expense', 'חשמל', 540, current_date - 9, 'חשמל שטחים משותפים');

-- ================= issues =================
insert into issues (id, building_id, title, description, category, location, urgency, status, reported_by, reporter_name, unit_id, assigned_to, assigned_name, tech_notes, cost, created_at, updated_at) values
 ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'המעלית נתקעת בין קומות 3 ו-4', 'המעלית נעצרת לכמה שניות ואז ממשיכה. הדיירים מאוד חוששים.', 'elevator', 'מעלית ראשית', 'high', 'assigned', null, 'משפחת רוזן', pg_temp.u(5), pg_temp.usr('a', 3), 'אבי מזרחי', '', null, now() - interval '2 days', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'נזילה בצנרת בחניון', 'כתם רטיבות גדל על התקרה ליד חניה 7.', 'plumbing', 'חניון', 'medium', 'in_progress', pg_temp.usr('a', 2), 'דני לוי', pg_temp.u(12), pg_temp.usr('a', 4), 'יוסי אברהם', 'זוהה צינור סדוק, הוזמן חלק חילוף.', null, now() - interval '5 days', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'נורה שרופה בחדר המדרגות – קומה 2', 'חשוך מאוד בערב.', 'electric', 'חדר מדרגות', null, 'open', null, 'אורית שמעוני', pg_temp.u(2), null, null, '', null, now() - interval '1 day', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'לובי מלוכלך אחרי שיפוץ בדירה 9', 'שאריות בניין בכניסה לבניין.', 'cleaning', 'לובי', null, 'open', null, 'משפחת מזרחי', pg_temp.u(11), null, null, '', null, now() - interval '3 days', now() - interval '3 days'),
 ('40000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', 'השקיה לא עובדת בגינה', 'הדשא מתייבש, המערכת לא מופעלת.', 'gardening', 'גינה קדמית', 'low', 'assigned', null, 'חיים סגל', pg_temp.u(8), pg_temp.usr('a', 3), 'אבי מזרחי', '', null, now() - interval '4 days', now() - interval '2 days'),
 ('40000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001', 'תקלה בתאורת גג', 'התאורה בגג נדלקת ונכבית.', 'electric', 'גג', 'medium', 'done', null, 'משפחת אלון', pg_temp.u(7), pg_temp.usr('a', 5), 'שלמה קדוש', 'הוחלף מפסק פוטו-סל.', 320, now() - interval '14 days', now() - interval '10 days'),
 ('40000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000002', 'דלת כניסה לא ננעלת', 'המנעול תקוע.', 'electric', 'כניסה ראשית', null, 'open', pg_temp.usr('b', 4), 'שירה גולן', pg_temp.u(101), null, null, '', null, now() - interval '1 day', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000003', 'נזילה בגג', 'רטיבות בקומה העליונה.', 'plumbing', 'גג', 'high', 'open', null, 'גיל מנור', pg_temp.u(206), null, null, '', null, now() - interval '2 days', now() - interval '2 days');

insert into issue_events (issue_id, text, created_at) values
 ('40000000-0000-0000-0000-000000000001', 'התקלה נפתחה', now() - interval '2 days'), ('40000000-0000-0000-0000-000000000001', 'שויכה לאבי מזרחי', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000002', 'התקלה נפתחה', now() - interval '5 days'), ('40000000-0000-0000-0000-000000000002', 'שויכה ליוסי אברהם', now() - interval '4 days'), ('40000000-0000-0000-0000-000000000002', 'הטיפול החל', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000003', 'התקלה נפתחה', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000004', 'התקלה נפתחה', now() - interval '3 days'),
 ('40000000-0000-0000-0000-000000000005', 'התקלה נפתחה', now() - interval '4 days'), ('40000000-0000-0000-0000-000000000005', 'שויכה לאבי מזרחי', now() - interval '2 days'),
 ('40000000-0000-0000-0000-000000000006', 'התקלה נפתחה', now() - interval '14 days'), ('40000000-0000-0000-0000-000000000006', 'שויכה לשלמה קדוש', now() - interval '12 days'), ('40000000-0000-0000-0000-000000000006', 'הושלמה – עלות ₪320', now() - interval '10 days'),
 ('40000000-0000-0000-0000-000000000007', 'התקלה נפתחה', now() - interval '1 day'),
 ('40000000-0000-0000-0000-000000000008', 'התקלה נפתחה', now() - interval '2 days');

insert into transactions (building_id, type, category, amount, occurred_on, description, issue_id)
values ('20000000-0000-0000-0000-000000000001', 'expense', 'תיקונים', 320, current_date - 10, 'תיקון: תקלה בתאורת גג', '40000000-0000-0000-0000-000000000006');

-- The insert trigger notified the managers about every seeded issue; keep only the two un-prioritized ones unread.
update notifications set read = true where issue_id not in ('40000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000008');

-- ================= polls =================
insert into polls (id, building_id, title, description, ends_at, closed, created_by, created_at) values
 ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'שיפוץ הלובי', 'הצעה לשפץ את לובי הכניסה: צבע חדש, תאורת לד וריצוף. עלות משוערת: ₪18,000.', now() + interval '8 days', false, pg_temp.usr('a', 1), now() - interval '6 days'),
 ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'החלפת חברת ניקיון', 'האם להחליף את חברת הניקיון הנוכחית בחברה בעלת מחיר נמוך ב-15%?', now() + interval '11 days', false, pg_temp.usr('a', 1), now() - interval '3 days'),
 ('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'התקנת מצלמות אבטחה', 'התקנת 4 מצלמות בכניסות ובחניון.', now() - interval '10 days', true, pg_temp.usr('a', 1), now() - interval '40 days'),
 ('50000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'צביעת חדר המדרגות', 'צביעה מלאה של חדר המדרגות.', now() + interval '14 days', false, pg_temp.usr('b', 2), now() - interval '2 days');

insert into poll_options (poll_id, text, position) values
 ('50000000-0000-0000-0000-000000000001', 'בעד – לשפץ', 1), ('50000000-0000-0000-0000-000000000001', 'נגד – לא עכשיו', 2), ('50000000-0000-0000-0000-000000000001', 'נמנע', 3),
 ('50000000-0000-0000-0000-000000000002', 'להחליף', 1), ('50000000-0000-0000-0000-000000000002', 'להישאר עם החברה הנוכחית', 2),
 ('50000000-0000-0000-0000-000000000003', 'בעד', 1), ('50000000-0000-0000-0000-000000000003', 'נגד', 2),
 ('50000000-0000-0000-0000-000000000004', 'בעד', 1), ('50000000-0000-0000-0000-000000000004', 'נגד', 2);

insert into poll_votes (poll_id, unit_id, option_id)
select v.p::uuid, pg_temp.u(v.un), o.id
from (values
  ('50000000-0000-0000-0000-000000000001', 1, 1), ('50000000-0000-0000-0000-000000000001', 2, 1), ('50000000-0000-0000-0000-000000000001', 3, 2),
  ('50000000-0000-0000-0000-000000000001', 4, 1), ('50000000-0000-0000-0000-000000000001', 5, 1), ('50000000-0000-0000-0000-000000000001', 6, 3),
  ('50000000-0000-0000-0000-000000000001', 7, 2), ('50000000-0000-0000-0000-000000000001', 8, 1), ('50000000-0000-0000-0000-000000000001', 9, 1),
  ('50000000-0000-0000-0000-000000000001', 10, 2), ('50000000-0000-0000-0000-000000000001', 15, 1),
  ('50000000-0000-0000-0000-000000000002', 1, 2), ('50000000-0000-0000-0000-000000000002', 3, 2), ('50000000-0000-0000-0000-000000000002', 4, 1),
  ('50000000-0000-0000-0000-000000000002', 6, 2), ('50000000-0000-0000-0000-000000000002', 9, 1), ('50000000-0000-0000-0000-000000000002', 13, 2),
  ('50000000-0000-0000-0000-000000000002', 14, 2), ('50000000-0000-0000-0000-000000000002', 16, 1)
) v(p, un, pos) join poll_options o on o.poll_id = v.p::uuid and o.position = v.pos;

insert into poll_votes (poll_id, unit_id, option_id)
select '50000000-0000-0000-0000-000000000003', pg_temp.u(n), o.id
from generate_series(1, 18) n
join poll_options o on o.poll_id = '50000000-0000-0000-0000-000000000003' and o.position = case when (n - 1) % 4 = 0 then 2 else 1 end;

-- ================= announcements =================
insert into announcements (building_id, title, body, pinned, urgent, author, author_name, created_at) values
 ('20000000-0000-0000-0000-000000000001', '⚠️ הפסקת מים מתוכננת', 'ביום חמישי בין 09:00 ל-13:00 תתבצע הפסקת מים לצורך תיקון צנרת בחניון. אנא התארגנו בהתאם.', true, true, pg_temp.usr('a', 1), 'רונית כהן', now() - interval '1 day'),
 ('20000000-0000-0000-0000-000000000001', 'אסיפת דיירים שנתית', 'האסיפה השנתית תתקיים בלובי ביום שלישי הקרוב בשעה 20:00. נשמח לראותכם!', true, false, pg_temp.usr('a', 1), 'רונית כהן', now() - interval '4 days'),
 ('20000000-0000-0000-0000-000000000001', 'תזכורת: פינוי גזם', 'פינוי גזם יתבצע בכל יום שני. נא לא להשאיר שקיות בחדר המדרגות.', false, false, pg_temp.usr('a', 1), 'רונית כהן', now() - interval '9 days'),
 ('20000000-0000-0000-0000-000000000002', 'ברוכים הבאים למערכת', 'מעכשיו אפשר לדווח על תקלות ולשלם ועד דרך SmartVaad.', true, false, pg_temp.usr('b', 2), 'עמית ברק', now() - interval '3 days');
