// SmartVaad – Edge Function "admin-users"
// Creates / updates users on behalf of a building manager. Runs with the service role,
// so it re-checks on the server that the caller really manages the building.
//
// Deploy: Supabase Dashboard -> Edge Functions -> Deploy a new function -> "Via Editor",
// name it exactly  admin-users , paste this file, Deploy. (Keep "Verify JWT" ON.)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are injected automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (status: number, error: string) => json(status, { error });

const EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const COMMON = new Set(['password', 'password1', 'password123', 'passw0rd', '12345678', '123456789', 'qwerty123', 'iloveyou', 'admin123', 'welcome1', 'changeme']);

function passwordError(pw: string): string | null {
  if (pw.length < 8 || pw.length > 64) return 'הסיסמה חייבת להכיל 8 עד 64 תווים';
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9\s]/.test(pw)) return 'הסיסמה חייבת לכלול אות גדולה, אות קטנה, ספרה ותו מיוחד';
  if (COMMON.has(pw.toLowerCase())) return 'הסיסמה נפוצה מדי';
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail(405, 'Method not allowed');

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });

  const { data: auth } = await caller.auth.getUser();
  const callerId = auth.user?.id;
  if (!callerId) return fail(401, 'נדרשת התחברות');

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return fail(400, 'בקשה לא תקינה'); }
  const buildingId = body.building_id as string;
  if (!buildingId) return fail(400, 'חסר בניין');

  // --- authorization: caller must manage this building
  const { data: building } = await admin.from('buildings').select('id, org_id').eq('id', buildingId).maybeSingle();
  if (!building) return fail(404, 'הבניין לא נמצא');
  const { data: mine } = await admin.from('memberships').select('role, building_id').eq('user_id', callerId).eq('org_id', building.org_id).eq('active', true);
  const isOrgAdmin = (mine ?? []).some((m) => m.role === 'org_admin');
  const isManager = isOrgAdmin || (mine ?? []).some((m) => m.role === 'building_manager' && m.building_id === buildingId);
  if (!isManager) return fail(403, 'אין הרשאה לנהל משתמשים בבניין זה');

  // ------------------------------------------------------------------ create
  if (body.action === 'create') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const fullName = String(body.full_name ?? '').trim();
    const password = String(body.password ?? '');
    const uiRole = body.role as 'admin' | 'tenant' | 'maintenance';
    if (!fullName) return fail(400, 'נדרש שם מלא');
    if (!EMAIL.test(email) || email.length > 254) return fail(400, 'כתובת אימייל לא תקינה');
    const pwErr = passwordError(password);
    if (pwErr) return fail(400, pwErr);
    if (!['admin', 'tenant', 'maintenance'].includes(uiRole)) return fail(400, 'תפקיד לא חוקי');
    if (uiRole === 'admin' && !isOrgAdmin) return fail(403, 'רק מנהל ארגון יכול להוסיף מנהלים');

    let unitId: string | null = null;
    if (uiRole === 'tenant') {
      unitId = body.unit_id ?? null;
      const { data: unit } = await admin.from('units').select('id').eq('id', unitId ?? '').eq('building_id', buildingId).maybeSingle();
      if (!unit) return fail(400, 'יש לבחור דירה בבניין');
    }

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (cErr || !created.user) {
      return fail(400, /already|registered|exists/i.test(cErr?.message ?? '') ? 'כתובת האימייל כבר רשומה במערכת' : `יצירת המשתמש נכשלה: ${cErr?.message}`);
    }

    const membership = uiRole === 'admin'
      ? { role: 'building_manager', building_id: buildingId, unit_id: null }
      : uiRole === 'tenant'
        ? { role: 'tenant', building_id: buildingId, unit_id: unitId }
        : { role: 'maintenance', building_id: null, unit_id: null };
    const { error: mErr } = await admin.from('memberships').insert({
      user_id: created.user.id, org_id: building.org_id, title: body.title || null, ...membership,
    });
    if (mErr) {
      await admin.auth.admin.deleteUser(created.user.id); // roll back
      return fail(400, `שיוך המשתמש נכשל: ${mErr.message}`);
    }
    if (uiRole === 'tenant') await admin.from('units').update({ resident_name: fullName }).eq('id', unitId!);
    return json(200, { ok: true, user_id: created.user.id });
  }

  // ------------------------------------------------------------------ update
  if (body.action === 'update') {
    const userId = body.user_id as string;
    const { data: theirs } = await admin.from('memberships').select('id, role, building_id, unit_id').eq('user_id', userId).eq('org_id', building.org_id);
    if (!theirs?.length) return fail(404, 'המשתמש אינו שייך לארגון');
    if (!isOrgAdmin && theirs.some((m) => m.role === 'org_admin' || m.role === 'building_manager')) return fail(403, 'אין הרשאה לערוך מנהל');

    if (body.password) {
      const pwErr = passwordError(String(body.password));
      if (pwErr) return fail(400, pwErr);
      const { error } = await admin.auth.admin.updateUserById(userId, { password: String(body.password) });
      if (error) return fail(400, error.message);
    }
    if (body.full_name) {
      const name = String(body.full_name).trim();
      await admin.from('profiles').update({ full_name: name }).eq('id', userId);
      await admin.auth.admin.updateUserById(userId, { user_metadata: { full_name: name } });
      const tenant = theirs.find((m) => m.role === 'tenant' && m.unit_id);
      if (tenant) await admin.from('units').update({ resident_name: name }).eq('id', tenant.unit_id!);
    }
    if (body.title !== undefined) await admin.from('memberships').update({ title: body.title || null }).eq('user_id', userId).eq('org_id', building.org_id);
    return json(200, { ok: true });
  }

  return fail(400, 'פעולה לא מוכרת');
});
