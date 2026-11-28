import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Flag, HandHelping, MapPin, Trash2, Plus, Search, Shield, UserCog, Wrench } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader, StatusBadge, UrgencyBadge } from '../components/ui';
import { categoryLabel, fmtDate, fmtMoney, statusLabel, timeAgo, urgencyLabel } from '../lib/labels';
import type { Issue, IssueStatus, Urgency } from '../types';
import { workersOf } from '../lib/selectors';
import IssueForm from './IssueForm';

const urgencyRank = (u?: string, admin = false) => (u ? { high: 0, medium: 1, low: 2 }[u] ?? 3 : admin ? -1 : 3);

export default function Issues() {
  const { db, role, user } = useData();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [urgency, setUrgency] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string>();
  const [view, setView] = useState<'mine' | 'pool'>('mine');

  const scoped = useMemo(() => {
    let list = db.issues;
    if (role === 'maintenance') list = view === 'pool' ? list.filter((i) => i.status === 'open' && !i.assignedTo) : list.filter((i) => i.assignedTo === user.id);
    if (role === 'tenant' && mineOnly) list = list.filter((i) => i.unitId === user.unitId);
    return list;
  }, [db.issues, role, user, mineOnly, view]);

  const filtered = scoped
    .filter((i) => (!status || i.status === status) && (!category || i.category === category) && (!urgency || (urgency === 'none' ? !i.urgency : i.urgency === urgency)))
    .filter((i) => !q.trim() || `${i.title} ${i.location} ${i.description}`.includes(q.trim()))
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || urgencyRank(a.urgency, role === 'admin') - urgencyRank(b.urgency, role === 'admin') || b.createdAt.localeCompare(a.createdAt));

  const opened = db.issues.find((i) => i.id === openId);
  const hasFilters = q || status || category || urgency;

  return (
    <>
      <PageHeader
        title={role === 'maintenance' ? 'המשימות שלי' : 'תקלות ואחזקה'}
        subtitle={role === 'maintenance' ? (view === 'pool' ? 'תקלות פתוחות שאפשר לקחת לטיפול' : 'תקלות ששויכו אליך') : `${scoped.filter((i) => i.status !== 'done').length} תקלות פתוחות בבניין`}
        action={role !== 'maintenance' && <Button icon={Plus} onClick={() => setCreating(true)}>דיווח על תקלה</Button>}
      />

      {role === 'maintenance' && (
        <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-medium">
          {([['mine', 'המשימות שלי'], ['pool', `פתוחות לשיוך עצמי (${db.issues.filter((i) => i.status === 'open' && !i.assignedTo).length})`]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setView(k)} className={`rounded-lg px-4 py-2 transition ${view === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>{l}</button>
          ))}
        </div>
      )}

      <Card className="mb-4 p-3 sm:p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input pr-9" placeholder="חיפוש לפי כותרת, מיקום…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש" />
          </div>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="סטטוס">
            <option value="">כל הסטטוסים</option>{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="קטגוריה">
            <option value="">כל הקטגוריות</option>{Object.entries(categoryLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="input" value={urgency} onChange={(e) => setUrgency(e.target.value)} aria-label="דחיפות">
            <option value="">כל רמות הדחיפות</option>{role === 'admin' && <option value="none">טרם תועדפו</option>}{Object.entries(urgencyLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {role === 'tenant' && (
          <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
            הצג רק תקלות שדיווחתי עליהן
          </label>
        )}
      </Card>

      {filtered.length === 0 ? (
        <EmptyState icon={hasFilters ? Search : ClipboardCheck}
          title={hasFilters ? 'לא נמצאו תקלות תואמות' : role === 'maintenance' ? (view === 'pool' ? 'אין תקלות פתוחות לשיוך' : 'אין לך משימות כרגע') : 'אין תקלות בבניין 🎉'}
          text={hasFilters ? 'נסו לשנות או לנקות את הסינון.' : role === 'maintenance' ? (view === 'pool' ? 'כשידווחו תקלות חדשות שטרם שויכו, תוכל לקחת אותן מכאן.' : 'כשהוועד ישייך אליך תקלה, או כשתיקח תקלה פתוחה, היא תופיע כאן.') : 'כשיידווחו תקלות חדשות הן יופיעו כאן.'} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((i) => <IssueCard key={i.id} issue={i} onOpen={() => setOpenId(i.id)} />)}
        </div>
      )}

      {creating && <IssueForm onClose={() => setCreating(false)} />}
      {opened && <IssueDetail issue={opened} onClose={() => setOpenId(undefined)} />}
    </>
  );
}

function IssueCard({ issue, onOpen }: { issue: Issue; onOpen: () => void }) {
  const { db, user, role, run, toast } = useData();
  const free = issue.status === 'open' && !issue.assignedTo;

  async function claim() {
    const r = await api.claimIssue(issue.id, user.id);
    await run(Promise.resolve(r.db));
    if (r.ok) toast('התקלה נוספה למשימות שלך'); else toast('התקלה כבר נלקחה על ידי אחר', 'error');
  }
  async function quickAssign(workerId: string) {
    if (!workerId) return;
    await run(api.assignIssue(issue.id, workerId));
    toast(`התקלה שויכה ל${db.accounts.find((a) => a.id === workerId)?.name}`);
  }
  const worker = issue.assignedName ? { name: issue.assignedName } : undefined;
  const mine = issue.unitId && issue.unitId === user.unitId;
  return (
    <Card className="cursor-pointer p-4 transition hover:-translate-y-0.5 hover:shadow-lg" onClick={onOpen} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="flex gap-3">
        {issue.image ? <img src={issue.image} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          : <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400"><Wrench size={22} /></div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold leading-snug text-slate-900">{issue.title}</h3>
            {mine && <Badge tone="indigo">שלי</Badge>}
          </div>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin size={12} />{issue.location} · {categoryLabel[issue.category]}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={issue.status} /><UrgencyBadge urgency={issue.urgency} unsetLabel={role === 'admin' ? 'טרם תועדפה' : undefined} />
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-slate-50 pt-2.5 text-xs text-slate-400">
        <span className="flex items-center gap-1"><UserCog size={12} />{worker ? worker.name : 'טרם שויך'}</span>
        <span>{timeAgo(issue.createdAt)}</span>
      </div>
      {free && role === 'maintenance' && (
        <Button size="sm" icon={HandHelping} className="mt-3 w-full" onClick={(e) => { e.stopPropagation(); claim(); }}>שייך אליי</Button>
      )}
      {free && role === 'admin' && (
        <select className="input mt-3 py-1.5 text-xs" value="" aria-label="שיוך מהיר" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => quickAssign(e.target.value)}>
          <option value="">שיוך מהיר לאיש אחזקה…</option>{workersOf(db).map((w) => <option key={w.id} value={w.id}>{w.name} – {w.title}</option>)}
        </select>
      )}
    </Card>
  );
}

function IssueDetail({ issue, onClose }: { issue: Issue; onClose: () => void }) {
  const { db, role, user, run, toast } = useData();
  const worker = issue.assignedName ? { name: issue.assignedName, title: db.accounts.find((a) => a.id === issue.assignedTo)?.title } : undefined;
  const [assignee, setAssignee] = useState(issue.assignedTo ?? '');
  const [confirmDel, setConfirmDel] = useState(false);
  const [newStatus, setNewStatus] = useState<IssueStatus>(issue.status === 'open' ? 'assigned' : issue.status);
  const [notes, setNotes] = useState(issue.techNotes);
  const [cost, setCost] = useState(issue.cost ? String(issue.cost) : '');

  const canWork = role === 'maintenance' && issue.assignedTo === user.id;
  useEffect(() => {
    if (role === 'admin' && db.notifications.some((n) => n.issueId === issue.id && !n.read)) run(api.markNotificationsRead(issue.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.id, role]);

  async function setUrg(u: Urgency) {
    await run(api.setUrgency(issue.id, u));
    toast(`רמת הדחיפות נקבעה: ${urgencyLabel[u]}`);
  }

  const canClaim = role === 'maintenance' && issue.status === 'open' && !issue.assignedTo;

  async function claim() {
    const r = await api.claimIssue(issue.id, user.id);
    await run(Promise.resolve(r.db));
    if (r.ok) { toast('התקלה נוספה למשימות שלך'); onClose(); } else toast('התקלה כבר נלקחה על ידי אחר', 'error');
  }

  async function unassign() {
    await run(api.unassignIssue(issue.id));
    toast('השיוך בוטל – התקלה חזרה למאגר הפתוחות', 'info');
    onClose();
  }

  async function assign() {
    if (!assignee) return toast('בחרו איש אחזקה', 'error');
    await run(api.assignIssue(issue.id, assignee));
    toast(`התקלה שויכה ל${db.accounts.find((w) => w.id === assignee)?.name}`);
  }

  async function save() {
    const c = cost.trim() === '' ? undefined : Number(cost);
    if (c !== undefined && (!Number.isFinite(c) || c < 0)) return toast('עלות לא תקינה', 'error');
    if (newStatus === 'done' && !notes.trim()) return toast('יש להוסיף הערת סיום לפני סגירת התקלה', 'error');
    await run(api.updateIssue(issue.id, { status: newStatus, techNotes: notes.trim(), cost: c }));
    toast(c ? `הטיפול עודכן · עלות ${fmtMoney(c)} נרשמה כהוצאה` : 'הטיפול עודכן');
    onClose();
  }

  return (
    <Modal title={issue.title} onClose={onClose} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5"><StatusBadge status={issue.status} /><UrgencyBadge urgency={issue.urgency} unsetLabel={role === 'admin' ? 'טרם תועדפה' : undefined} /><Badge>{categoryLabel[issue.category]}</Badge></div>
        {issue.image && <img src={issue.image} alt="תמונת התקלה" className="max-h-64 w-full rounded-xl object-cover" />}
        <p className="text-sm leading-relaxed text-slate-600">{issue.description || 'ללא תיאור.'}</p>
        <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <div><dt className="text-xs text-slate-400">מיקום</dt><dd className="font-medium">{issue.location}</dd></div>
          <div><dt className="text-xs text-slate-400">דווח על ידי</dt><dd className="font-medium">{issue.reportedBy}</dd></div>
          <div><dt className="text-xs text-slate-400">תאריך פתיחה</dt><dd className="font-medium">{fmtDate(issue.createdAt)}</dd></div>
          <div><dt className="text-xs text-slate-400">איש אחזקה</dt><dd className="font-medium">{worker ? `${worker.name}${worker.title ? ` (${worker.title})` : ''}` : 'טרם שויך'}</dd></div>
        </dl>

        {issue.techNotes && !canWork && (
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-sm"><p className="mb-1 text-xs font-semibold text-indigo-700">הערת טכנאי</p>{issue.techNotes}</div>
        )}
        {issue.cost !== undefined && role !== 'tenant' && !canWork && <p className="text-sm text-slate-600">עלות תיקון: <b>{fmtMoney(issue.cost)}</b></p>}

        {role === 'admin' && issue.status !== 'done' && (
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Flag size={15} className="text-indigo-500" />רמת דחיפות (נקבעת על ידי הוועד)</p>
            <div className="mb-4 grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as Urgency[]).map((u) => (
                <button key={u} onClick={() => setUrg(u)} aria-pressed={issue.urgency === u}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${issue.urgency === u
                    ? u === 'high' ? 'border-red-300 bg-red-50 text-red-700' : u === 'medium' ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-slate-300 bg-slate-100 text-slate-700'
                    : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{urgencyLabel[u]}</button>
              ))}
            </div>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Shield size={15} className="text-indigo-500" />שיוך לאיש אחזקה</p>
            <div className="flex gap-2">
              <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label="איש אחזקה">
                <option value="">בחרו…</option>{workersOf(db).map((w) => <option key={w.id} value={w.id}>{w.name} – {w.title}</option>)}
              </select>
              <Button onClick={assign} disabled={!assignee || assignee === issue.assignedTo}>שייך</Button>
            </div>
            {issue.assignedTo && <Button size="sm" variant="ghost" className="mt-2" onClick={unassign}>ביטול שיוך – החזרה למאגר הפתוחות</Button>}
            {!issue.assignedTo && <p className="mt-2 text-xs text-slate-400">אפשר גם להשאיר פתוחה – אנשי אחזקה יוכלו לקחת אותה בעצמם.</p>}
          </div>
        )}

        {canClaim && <Button icon={HandHelping} className="w-full" onClick={claim}>שייך אליי – אני לוקח את התקלה</Button>}

        {canWork && (
          <div className="space-y-3 rounded-xl border border-slate-200 p-3">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Wrench size={15} className="text-indigo-500" />עדכון טיפול</p>
            <Field label="סטטוס">
              <select className="input" value={newStatus} onChange={(e) => setNewStatus(e.target.value as IssueStatus)}>
                {(['assigned', 'in_progress', 'done'] as IssueStatus[]).map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
              </select>
            </Field>
            <Field label={newStatus === 'done' ? 'הערת סיום *' : 'הערות טכנאי'}><textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="מה בוצע / מה נדרש להמשך…" /></Field>
            <Field label="עלות תיקון (₪)"><input className="input" type="number" min="0" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0" /></Field>
            {cost && Number(cost) > 0 && <p className="text-xs text-slate-500">העלות תירשם אוטומטית כהוצאה בתקציב הבניין.</p>}
            <Button icon={CheckCircle2} className="w-full" onClick={save}>שמירת עדכון</Button>
          </div>
        )}

        {role === 'admin' && (
          <div className="border-t border-slate-100 pt-3">
            <Button size="sm" variant="danger" icon={Trash2} onClick={() => setConfirmDel(true)}>מחיקת תקלה</Button>
          </div>
        )}
        {confirmDel && (
          <ConfirmDialog title="מחיקת תקלה" confirmLabel="מחק תקלה" onClose={() => setConfirmDel(false)}
            text={`למחוק את התקלה "${issue.title}" יחד עם ההיסטוריה והתמונה שלה? ${issue.cost ? `עלות התיקון (${fmtMoney(issue.cost)}) תישאר ביומן ההוצאות. ` : ''}הפעולה אינה הפיכה.`}
            onConfirm={async () => { await run(api.deleteIssue(issue.id)); toast('התקלה נמחקה', 'info'); onClose(); }} />
        )}

        <div>
          <p className="mb-2 text-sm font-semibold">היסטוריית טיפול</p>
          <ol className="space-y-2 border-r-2 border-slate-100 pr-4">
            {[...issue.history].reverse().map((h, idx) => (
              <li key={idx} className="relative text-sm">
                <span className="absolute -right-[21px] top-1.5 h-2 w-2 rounded-full bg-indigo-400" />
                {h.text}<span className="mr-2 text-xs text-slate-400">{fmtDate(h.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Modal>
  );
}

