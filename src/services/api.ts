import { supabase } from '../lib/supabase';
import type { Account, Announcement, DB, Issue, IssueCategory, IssueStatus, Role, Unit } from '../types';
import { CURRENT_MONTH } from '../lib/dates';
import { FunctionsHttpError } from '@supabase/supabase-js';

/* ------------------------------------------------------------------ context */
export interface BuildingAccess {
  id: string; name: string; orgId: string; orgName: string; orgType: 'management_company' | 'committee';
  role: Role; unitId?: string; title?: string;
}
interface Ctx { userId: string; userName: string; buildingId: string; orgId: string; role: Role }
let ctx: Ctx | null = null;
export const setContext = (c: Ctx | null) => { ctx = c; };
const need = (): Ctx => { if (!ctx) throw new Error('אין בניין פעיל'); return ctx; };
const ok = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

/* ------------------------------------------------------------------ session / access */
export async function loadAccess(userId: string) {
  const [prof, mems, blds, orgs] = await Promise.all([
    supabase.from('profiles').select('full_name,email').eq('id', userId).maybeSingle(),
    supabase.from('memberships').select('role,org_id,building_id,unit_id,title').eq('user_id', userId).eq('active', true),
    supabase.from('buildings').select('id,name,org_id').order('name'),
    supabase.from('organizations').select('id,name,type'),
  ]);
  const memberships = ok(mems) as { role: string; org_id: string; building_id: string | null; unit_id: string | null; title: string | null }[];
  const orgMap = new Map((ok(orgs) as { id: string; name: string; type: 'management_company' | 'committee' }[]).map((o) => [o.id, o]));
  const access: BuildingAccess[] = [];
  for (const b of ok(blds) as { id: string; name: string; org_id: string }[]) {
    const mine = memberships.filter((m) => m.org_id === b.org_id);
    const manage = mine.find((m) => (m.role === 'org_admin') || (m.role === 'building_manager' && m.building_id === b.id));
    const maint = mine.find((m) => m.role === 'maintenance' && (!m.building_id || m.building_id === b.id));
    const tenant = mine.find((m) => m.role === 'tenant' && m.building_id === b.id);
    const m = manage ?? maint ?? tenant;
    if (!m) continue;
    const org = orgMap.get(b.org_id);
    access.push({
      id: b.id, name: b.name, orgId: b.org_id, orgName: org?.name ?? '', orgType: org?.type ?? 'committee',
      role: manage ? 'admin' : maint ? 'maintenance' : 'tenant', unitId: tenant?.unit_id ?? undefined, title: m.title ?? undefined,
    });
  }
  const profile = prof.data as { full_name: string; email: string } | null;
  return { name: profile?.full_name ?? '', email: profile?.email ?? '', access };
}

/* ------------------------------------------------------------------ load everything for the active building */
const ensured = new Set<string>();

export async function load(): Promise<DB> {
  const c = need();
  const b = c.buildingId;
  const isStaffView = c.role !== 'maintenance';

  if (c.role === 'admin' && !ensured.has(b)) {
    ensured.add(b);
    await supabase.rpc('generate_month_payments', { p_building: b });
    await supabase.rpc('refresh_late_payments', { p_building: b });
  }

  const [units, issues, payments, tx, polls, anns, notifs, stats, members, myVotes] = await Promise.all([
    supabase.from('units').select('*').eq('building_id', b).order('number'),
    supabase.from('issues').select('*').eq('building_id', b).order('created_at', { ascending: false }),
    supabase.from('payments').select('*').eq('building_id', b),
    supabase.from('transactions').select('*').eq('building_id', b).order('occurred_on', { ascending: false }),
    supabase.from('polls').select('*, poll_options(id,text,position)').eq('building_id', b).order('created_at', { ascending: false }),
    supabase.from('announcements').select('*').eq('building_id', b).order('created_at', { ascending: false }),
    supabase.from('notifications').select('*').eq('building_id', b).order('created_at', { ascending: false }).limit(50),
    isStaffView ? supabase.rpc('collection_stats', { p_building: b, p_month: `${CURRENT_MONTH}-01` }) : Promise.resolve({ data: null, error: null }),
    supabase.from('memberships').select('id,user_id,role,unit_id,building_id,title,active, profiles(full_name,email)').eq('org_id', c.orgId),
    supabase.from('poll_votes').select('poll_id,unit_id,option_id'),
  ]);

  const issueRows = ok(issues) as any[];
  const ids = issueRows.map((i) => i.id);
  const events = ids.length ? ok(await supabase.from('issue_events').select('issue_id,text,created_at').in('issue_id', ids).order('created_at')) as any[] : [];

  // signed URLs for photos
  const paths = issueRows.map((i) => i.image_path).filter(Boolean) as string[];
  const urls = new Map<string, string>();
  if (paths.length) {
    const signed = await supabase.storage.from('issue-images').createSignedUrls(paths, 3600);
    (signed.data ?? []).forEach((s) => { if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl); });
  }

  const issueList: Issue[] = issueRows.map((i) => ({
    id: i.id, title: i.title, description: i.description, category: i.category as IssueCategory, location: i.location,
    urgency: i.urgency ?? undefined, status: i.status as IssueStatus, image: i.image_path ? urls.get(i.image_path) : undefined,
    reportedBy: i.reporter_name, unitId: i.unit_id ?? undefined, assignedTo: i.assigned_to ?? undefined, assignedName: i.assigned_name ?? undefined,
    createdAt: i.created_at, updatedAt: i.updated_at, techNotes: i.tech_notes, cost: i.cost != null ? Number(i.cost) : undefined,
    history: events.filter((e) => e.issue_id === i.id).map((e) => ({ at: e.created_at, text: e.text })),
  }));

  const pollRows = ok(polls) as any[];
  const votes = (ok(myVotes) ?? []) as { poll_id: string; unit_id: string; option_id: string }[];
  const pollList = await Promise.all(pollRows.map(async (p) => {
    const res = isStaffView ? await supabase.rpc('poll_results', { p_poll: p.id }) : { data: [] };
    const results: Record<string, number> = {};
    ((res.data ?? []) as { option_id: string; votes: number | string }[]).forEach((r) => { results[r.option_id] = Number(r.votes); });
    const mine: Record<string, string> = {};
    votes.filter((v) => v.poll_id === p.id).forEach((v) => { mine[v.unit_id] = v.option_id; });
    return {
      id: p.id, title: p.title, description: p.description, createdAt: p.created_at, endsAt: p.ends_at, closed: p.closed || new Date(p.ends_at) < new Date(),
      options: [...p.poll_options].sort((x: any, y: any) => x.position - y.position).map((o: any) => ({ id: o.id, text: o.text })),
      results, myVotes: mine,
    };
  }));

  const unitList: Unit[] = (ok(units) as any[]).map((u) => ({
    id: u.id, number: u.number, floor: u.floor, tenantName: u.resident_name ?? '', phone: u.resident_phone ?? '', monthlyFee: Number(u.monthly_fee),
  }));

  const seen = new Set<string>();
  const accounts: Account[] = [];
  for (const m of ok(members) as any[]) {
    if (m.building_id && m.building_id !== b) continue;
    if (seen.has(m.user_id)) continue;
    seen.add(m.user_id);
    accounts.push({
      id: m.user_id, name: m.profiles?.full_name ?? '', email: m.profiles?.email ?? '', active: m.active, title: m.title ?? undefined,
      role: m.role === 'maintenance' ? 'maintenance' : m.role === 'tenant' ? 'tenant' : 'admin', unitId: m.unit_id ?? undefined,
    });
  }

  const st = (stats.data as any[] | null)?.[0];
  return {
    units: unitList, accounts, issues: issueList,
    payments: (ok(payments) as any[]).map((p) => ({
      id: p.id, unitId: p.unit_id, month: String(p.month).slice(0, 7), amount: Number(p.amount), status: p.status,
      paidAt: p.paid_at ?? undefined, remindedAt: p.reminded_at ?? undefined,
    })),
    transactions: (ok(tx) as any[]).map((t) => ({
      id: t.id, type: t.type, category: t.category, amount: Number(t.amount), date: t.occurred_on, description: t.description, issueId: t.issue_id ?? undefined,
    })),
    polls: pollList,
    announcements: (ok(anns) as any[]).map((a) => ({
      id: a.id, title: a.title, body: a.body, pinned: a.pinned, urgent: a.urgent, author: a.author_name, createdAt: a.created_at,
    })),
    notifications: (ok(notifs) as any[]).map((n) => ({ id: n.id, type: n.type, issueId: n.issue_id, text: n.text, createdAt: n.created_at, read: n.read })),
    collection: {
      units: st?.units ?? 0, total: Number(st?.total ?? 0), paid: Number(st?.paid ?? 0),
      paidUnits: st?.paid_units ?? 0, lateUnits: st?.late_units ?? 0, pendingUnits: st?.pending_units ?? 0,
    },
  };
}

/** Wraps a write: performs it, then returns the fresh DB. Errors bubble to AppContext.run (toast). */
async function write(fn: () => PromiseLike<{ error: { message: string } | null }>): Promise<DB> {
  const r = await fn();
  if (r.error) throw new Error(r.error.message);
  return load();
}
const rpc = (name: string, args: Record<string, unknown>) => write(() => supabase.rpc(name, args));

const dataUrlToBlob = async (d: string) => (await fetch(d)).blob();

export interface NewIssueInput {
  title: string; description: string; category: IssueCategory; location: string; image?: string;
  reportedBy?: string; unitId?: string;
}

export const api = {
  load,

  /* ---------------- issues ---------------- */
  createIssue: async (input: NewIssueInput) => {
    const c = need();
    let path: string | null = null;
    if (input.image) {
      path = `${c.buildingId}/${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from('issue-images').upload(path, await dataUrlToBlob(input.image), { contentType: 'image/jpeg' });
      if (up.error) throw new Error(`העלאת התמונה נכשלה: ${up.error.message}`);
    }
    return rpc('report_issue', {
      p_building: c.buildingId, p_title: input.title, p_description: input.description,
      p_category: input.category, p_location: input.location, p_image_path: path,
    });
  },
  setUrgency: (issueId: string, urgency: string) => rpc('set_urgency', { p_issue: issueId, p_urgency: urgency }),
  assignIssue: (issueId: string, workerId: string) => rpc('assign_issue', { p_issue: issueId, p_worker: workerId }),
  unassignIssue: (issueId: string) => rpc('unassign_issue', { p_issue: issueId }),
  claimIssue: async (issueId: string, _workerId?: string): Promise<{ db: DB; ok: boolean }> => {
    const r = await supabase.rpc('claim_issue', { p_issue: issueId });
    if (r.error) throw new Error(r.error.message);
    return { db: await load(), ok: r.data === true };
  },
  updateIssue: (issueId: string, patch: { status: IssueStatus; techNotes: string; cost?: number }) =>
    rpc('update_issue_work', { p_issue: issueId, p_status: patch.status, p_notes: patch.techNotes, p_cost: patch.cost ?? null }),
  deleteIssue: async (issueId: string) => {
    const r = await supabase.rpc('delete_issue', { p_issue: issueId });
    if (r.error) throw new Error(r.error.message);
    if (r.data) await supabase.storage.from('issue-images').remove([r.data as string]); // best effort
    return load();
  },
  markNotificationsRead: (issueId?: string) => {
    const c = need();
    return write(() => {
      let q = supabase.from('notifications').update({ read: true }).eq('user_id', c.userId).eq('read', false);
      if (issueId) q = q.eq('issue_id', issueId);
      return q;
    });
  },

  /* ---------------- finance ---------------- */
  markPaid: async (unitId: string) => {
    const p = ok(await supabase.from('payments').select('id').eq('unit_id', unitId).eq('month', `${CURRENT_MONTH}-01`).maybeSingle()) as { id: string } | null;
    if (!p) throw new Error('לא נמצא חיוב לחודש הנוכחי');
    return rpc('mark_paid', { p_payment: p.id });
  },
  payMyFee: (unitId: string) => rpc('pay_my_fee', { p_unit: unitId }),
  sendReminder: async (unitId: string) => {
    const p = ok(await supabase.from('payments').select('id').eq('unit_id', unitId).eq('month', `${CURRENT_MONTH}-01`).maybeSingle()) as { id: string } | null;
    if (!p) throw new Error('לא נמצא חיוב לחודש הנוכחי');
    return rpc('send_reminder', { p_payment: p.id });
  },
  addExpense: (input: { category: string; amount: number; description: string; date: string }) => {
    const c = need();
    return write(() => supabase.from('transactions').insert({
      building_id: c.buildingId, type: 'expense', category: input.category, amount: input.amount,
      occurred_on: input.date, description: input.description, created_by: c.userId,
    }));
  },

  /* ---------------- polls ---------------- */
  createPoll: (input: { title: string; description: string; options: string[]; endsAt: string }) =>
    rpc('create_poll', {
      p_building: need().buildingId, p_title: input.title, p_description: input.description,
      p_options: input.options, p_ends_at: new Date(`${input.endsAt}T23:59:59`).toISOString(),
    }),
  vote: async (pollId: string, unitId: string, optionId: string): Promise<{ db: DB; ok: boolean; error?: string }> => {
    const r = await supabase.rpc('cast_vote', { p_poll: pollId, p_unit: unitId, p_option: optionId });
    return { db: await load(), ok: !r.error, error: r.error?.message };
  },
  closePoll: (pollId: string) => write(() => supabase.from('polls').update({ closed: true }).eq('id', pollId)),
  deletePoll: (pollId: string) => write(() => supabase.from('polls').delete().eq('id', pollId)),

  /* ---------------- announcements ---------------- */
  addAnnouncement: (input: Pick<Announcement, 'title' | 'body' | 'pinned' | 'urgent' | 'author'>) => {
    const c = need();
    return write(() => supabase.from('announcements').insert({
      building_id: c.buildingId, title: input.title, body: input.body, pinned: input.pinned, urgent: input.urgent,
      author: c.userId, author_name: c.userName,
    }));
  },
  togglePin: async (id: string) => {
    const a = ok(await supabase.from('announcements').select('pinned').eq('id', id).single()) as { pinned: boolean };
    return write(() => supabase.from('announcements').update({ pinned: !a.pinned }).eq('id', id));
  },
  deleteAnnouncement: (id: string) => write(() => supabase.from('announcements').delete().eq('id', id)),

  /* ---------------- accounts (admin) ---------------- */
  saveAccount: async (input: { id?: string; name: string; email: string; password: string; role: Role; unitId?: string; title?: string }): Promise<{ db: DB; error?: string }> => {
    const c = need();
    const body = input.id
      ? { action: 'update', building_id: c.buildingId, user_id: input.id, full_name: input.name, title: input.title, password: input.password || undefined }
      : { action: 'create', building_id: c.buildingId, role: input.role, email: input.email, password: input.password, full_name: input.name, unit_id: input.unitId, title: input.title };
    const { error } = await supabase.functions.invoke('admin-users', { body });
    if (error) {
      let msg = 'הפעולה נכשלה';
      if (error instanceof FunctionsHttpError) { try { msg = (await error.context.json()).error ?? msg; } catch { /* ignore */ } }
      else if (/Failed to send|not found|404/i.test(error.message)) msg = 'פונקציית ניהול המשתמשים עדיין לא הופעלה ב-Supabase (ראו supabase/README.md)';
      return { db: await load(), error: msg };
    }
    return { db: await load() };
  },
  setAccountActive: async (userId: string, active: boolean): Promise<{ db: DB; error?: string }> => {
    const c = need();
    const r = await supabase.from('memberships').update({ active }).eq('user_id', userId).eq('org_id', c.orgId).or(`building_id.is.null,building_id.eq.${c.buildingId}`).select('id');
    const blocked = !r.error && (r.data?.length ?? 0) === 0;
    return { db: await load(), error: r.error?.message ?? (blocked ? 'אין הרשאה לשנות משתמש זה' : undefined) };
  },
  deleteAccount: async (userId: string): Promise<{ db: DB; error?: string }> => {
    const c = need();
    const r = await supabase.from('memberships').delete().eq('user_id', userId).eq('org_id', c.orgId).or(`building_id.is.null,building_id.eq.${c.buildingId}`).select('id');
    const blocked = !r.error && (r.data?.length ?? 0) === 0;
    return { db: await load(), error: r.error?.message ?? (blocked ? 'אין הרשאה למחוק משתמש זה' : undefined) };
  },
};
