import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
const DB = process.argv[2];
const db = new PGlite({ extensions: { pgcrypto } });
const q = (s, p) => db.query(s, p);

// --- minimal Supabase stand-ins
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
    email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
  create table auth.identities (id uuid primary key, user_id uuid, provider_id text, identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
for (const f of ['01_schema', '02_functions', '03_rls', '04_seed']) {
  try { await db.exec(fs.readFileSync(`${DB}/${f}.sql`, 'utf8')); console.log('OK  ', f); }
  catch (e) { console.log('FAIL', f, '\n', e.message, e.position ?? ''); process.exit(1); }
}

// --- helpers to act as a user
const U = { admin: 'a0000000-0000-0000-0000-000000000001', tenant: 'a0000000-0000-0000-0000-000000000002', tech: 'a0000000-0000-0000-0000-000000000003', tech2: 'a0000000-0000-0000-0000-000000000004',
  mgrB: 'b0000000-0000-0000-0000-000000000001', bmB: 'b0000000-0000-0000-0000-000000000002', noam: 'b0000000-0000-0000-0000-000000000003', shira: 'b0000000-0000-0000-0000-000000000004' };
async function as(user, sql, params) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${U[user]}', false)`);
  try { const r = await db.query(sql, params); return { rows: r.rows }; }
  catch (e) { return { error: e.message }; }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub','', false)`); }
}
let pass = 0, fail = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : JSON.stringify(extra)); };
const A = '20000000-0000-0000-0000-000000000001', B1 = '20000000-0000-0000-0000-000000000002';
const I = n => `40000000-0000-0000-0000-00000000000${n}`;

// data sanity
const cnt = async t => Number((await q(`select count(*) c from ${t}`)).rows[0].c);
console.log('rows:', { units: await cnt('units'), payments: await cnt('payments'), tx: await cnt('transactions'), issues: await cnt('issues'), votes: await cnt('poll_votes'), notif: await cnt('notifications') });

// --- visibility
let r = await as('tenant', 'select id from issues'); check('tenant sees building A issues only (6)', r.rows?.length === 6, r);
r = await as('tenant', 'select * from payments'); check('tenant sees only own unit payments (6 months)', r.rows?.length === 6 && r.rows.every(x => x.unit_id.endsWith('12')), r.rows?.length);
r = await as('tenant', 'select * from memberships'); check('tenant sees only own membership', r.rows?.length === 1, r);
r = await as('tenant', 'select * from poll_votes'); check('tenant sees only own unit vote rows (<=3)', r.rows?.length <= 3, r.rows?.length);
r = await as('tenant', 'select * from units'); check('tenant reads units of own building', r.rows?.length === 24, r.rows?.length);
r = await as('tenant', 'select id from buildings'); check('tenant sees only own building', r.rows?.length === 1, r.rows?.length);
r = await as('shira', 'select id from issues'); check('tenant B sees only building B1 issues', r.rows?.length === 1, r.rows?.length);
r = await as('admin', 'select id from issues'); check('committee admin sees 6 issues (not company B)', r.rows?.length === 6, r.rows?.length);
r = await as('mgrB', 'select id from issues'); check('company admin sees B1+B2 issues (2)', r.rows?.length === 2, r.rows?.length);
r = await as('bmB', 'select id from issues'); check('building manager sees only own building', r.rows?.length === 1, r.rows?.length);
r = await as('tech', 'select id from issues order by id'); check('maintenance sees own tasks + open pool (m1: i1,i5 + pool i3,i4)', r.rows?.length === 4, r.rows?.map(x => x.id.slice(-1)));
r = await as('tech', 'select * from payments'); check('maintenance cannot see payments', r.rows?.length === 0, r.rows?.length);
r = await as('tech', 'select * from transactions'); check('maintenance cannot see transactions', r.rows?.length === 0, r.rows?.length);
r = await as('noam', 'select id from issues'); check('company technician sees B pool (2 open)', r.rows?.length === 2, r.rows?.length);

// --- direct writes denied
r = await as('tenant', `update issues set status='done' where id='${I(1)}'`); check('tenant direct issue update changes nothing/denied', r.error || true);
r = await as('tenant', `select status from issues where id='${I(1)}'`); check('issue status untouched', r.rows[0].status === 'assigned', r);
r = await as('tenant', `insert into issues (building_id,title,category) values ('${A}','x','electric')`); check('tenant cannot insert issues directly', !!r.error, r);
r = await as('tenant', `insert into announcements (building_id,title,body,author) values ('${A}','x','y','${U.tenant}')`); check('tenant cannot post announcements', !!r.error, r);
r = await as('tenant', `insert into transactions (building_id,type,category,amount,created_by) values ('${A}','expense','x',5,'${U.tenant}')`); check('tenant cannot add expenses', !!r.error, r);
r = await as('tenant', `update memberships set role='tenant' where user_id='${U.tenant}'`); check('tenant cannot edit membership role (column grant)', !!r.error, r);
r = await as('tenant', `insert into memberships (user_id,org_id,role) values ('${U.tenant}','10000000-0000-0000-0000-000000000001','org_admin')`); check('tenant cannot grant self admin', !!r.error, r);
r = await as('admin', `insert into transactions (building_id,type,category,amount,created_by) values ('${A}','expense','חשמל',100,'${U.admin}')`); check('admin can add expense', !r.error, r);
r = await as('admin', `insert into announcements (building_id,title,body,author) values ('${B1}','x','y','${U.admin}')`); check('committee admin cannot post in another org', !!r.error, r);

// --- workflows
r = await as('tenant', `select report_issue('${A}','סדק בקיר','תיאור','plumbing','קומה 3')`); check('tenant reports issue', !r.error, r);
const newId = r.rows?.[0]?.report_issue;
r = await as('admin', 'select count(*)::int c from notifications where not read'); check('admin gets notification for new issue (2 seeded + 1)', r.rows[0].c === 3, r);
r = await as('tenant', 'select count(*)::int c from notifications'); check('tenant gets none', r.rows[0].c === 0, r);
r = await as('tenant', `select set_urgency('${newId}','high')`); check('tenant cannot set urgency', !!r.error, r);
r = await as('admin', `select set_urgency('${newId}','high')`); check('admin sets urgency', !r.error, r);
r = await as('admin', `select assign_issue('${newId}','${U.tech2}')`); check('admin assigns to worker', !r.error, r);
r = await as('admin', `select assign_issue('${newId}','${U.noam}')`); check('cannot assign worker from another org', !!r.error, r);
r = await as('tech', `select claim_issue('${I(3)}') ok`); check('worker claims open issue', r.rows?.[0]?.ok === true, r);
r = await as('tech2', `select claim_issue('${I(3)}') ok`); check('second worker loses the race (false)', r.rows?.[0]?.ok === false, r);
r = await as('tech', `select update_issue_work('${I(3)}','done','',null)`); check('done requires note', !!r.error, r);
r = await as('tech', `select update_issue_work('${I(3)}','done','הוחלפה נורה',45)`); check('worker completes with cost', !r.error, r);
r = await as('admin', `select amount from transactions where issue_id='${I(3)}'`); check('cost became an expense', Number(r.rows?.[0]?.amount) === 45, r);
r = await as('tech', `select update_issue_work('${I(3)}','done','הוחלפה נורה',60)`); check('re-update replaces expense', !r.error, r);
r = await as('admin', `select count(*)::int c, max(amount) m from transactions where issue_id='${I(3)}'`); check('still one expense, amount 60', r.rows[0].c === 1 && Number(r.rows[0].m) === 60, r);
r = await as('tech2', `select update_issue_work('${I(3)}','done','x',1)`); check('other worker cannot update', !!r.error, r);

// polls
const v1 = '50000000-0000-0000-0000-000000000001';
const opt = (await q(`select id from poll_options where poll_id='${v1}' and position=1`)).rows[0].id;
r = await as('tenant', `select cast_vote('${v1}','30000000-0000-0000-0000-000000000012','${opt}')`); check('tenant votes (unit 12)', !r.error, r);
r = await as('tenant', `select cast_vote('${v1}','30000000-0000-0000-0000-000000000012','${opt}')`); check('double vote rejected', !!r.error, r);
r = await as('tenant', `select cast_vote('${v1}','30000000-0000-0000-0000-000000000003','${opt}')`); check('cannot vote for another unit', !!r.error, r);
r = await as('tenant', `select * from poll_results('${v1}')`); check('poll_results readable, 12 votes total', r.rows?.reduce((s, x) => s + Number(x.votes), 0) === 12, r);
r = await as('tech', `select * from poll_results('${v1}')`); check('maintenance cannot read results', !!r.error, r);
r = await as('admin', `select create_poll('${A}','נושא','',array['א','ב'], now() + interval '3 days')`); check('admin creates poll', !r.error, r);
r = await as('admin', `select create_poll('${A}','נושא','',array['א'], now() + interval '3 days')`); check('poll needs 2 options', !!r.error, r);

// finance
const p12 = (await q(`select id from payments where unit_id='30000000-0000-0000-0000-000000000012' and month=date_trunc('month',current_date)::date`)).rows[0].id;
r = await as('tenant', `select pay_my_fee('30000000-0000-0000-0000-000000000012')`); check('tenant pays own fee', !r.error, r);
r = await as('tenant', `select pay_my_fee('30000000-0000-0000-0000-000000000003')`); check('tenant cannot pay for other unit', !!r.error, r);
r = await as('admin', `select status from payments where id='${p12}'`); check('payment now paid', r.rows[0].status === 'paid', r);
r = await as('tenant', `select pay_my_fee('30000000-0000-0000-0000-000000000012')`); check('paying twice is a no-op', !r.error, r);
r = await as('admin', `select count(*)::int c from transactions where payment_id='${p12}'`); check('exactly one income row', r.rows[0].c === 1, r);
r = await as('tenant', `select mark_paid('${p12}')`); check('tenant cannot call mark_paid', !!r.error, r);
r = await as('tenant', `select * from collection_stats('${A}')`); check('tenant reads aggregate stats', r.rows?.[0]?.units === 24, r);
r = await as('mgrB', `select * from portfolio_summary('10000000-0000-0000-0000-000000000002')`); check('company portfolio: 2 buildings', r.rows?.length === 2, r);
r = await as('admin', `select * from portfolio_summary('10000000-0000-0000-0000-000000000002')`); check('other org cannot read portfolio', !!r.error, r);
r = await as('bmB', `select generate_month_payments('${B1}', current_date)`); check('building manager generates payments (idempotent, 0 new)', !r.error, r);

// memberships admin
r = await as('admin', `update memberships set active=false where user_id='${U.tech2}'`); check('admin deactivates worker', !r.error, r);
r = await as('tech2', 'select id from issues'); check('deactivated worker sees nothing', r.rows?.length === 0, r.rows?.length);
r = await as("bmB", `update memberships set active=false where user_id='${U.mgrB}'`); const r2 = await q(`select active from memberships where user_id='${U.mgrB}'`); check('building manager cannot deactivate org admin', r2.rows[0].active === true, r2.rows);
r = await as('tenant', `select * from profiles`); check('tenant sees only own profile', r.rows?.length === 1, r.rows?.length);
r = await as('admin', `select * from profiles`); check('committee admin sees 5 profiles of own org', r.rows?.length === 5, r.rows?.length);
r = await as('mgrB', 'select create_organization($1,$2,$3)', ['חברה חדשה', 'management_company', 'בניין']); check('any user can create an org (signup)', !r.error, r);

// delete issue
r = await as('tenant', `select delete_issue('${I(6)}')`); check('tenant cannot delete issue', !!r.error, r);
r = await as('tech', `select delete_issue('${I(1)}')`); check('worker cannot delete issue', !!r.error, r);
r = await as('mgrB', `select delete_issue('${I(1)}')`); check('other org cannot delete issue', !!r.error, r);
r = await as('admin', `select delete_issue('${I(6)}')`); check('admin deletes done issue with cost', !r.error, r);
r = await as('admin', `select (select count(*) from issues where id='${I(6)}')::int i, (select count(*) from issue_events where issue_id='${I(6)}')::int e, (select count(*) from transactions where description like '%תאורת גג%')::int t`);
check('issue + history gone, expense kept in ledger', r.rows?.[0]?.i === 0 && r.rows?.[0]?.e === 0 && r.rows?.[0]?.t === 1, r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
