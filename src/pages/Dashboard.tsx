import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Flag, ArrowLeft, CheckCircle2, CreditCard, Landmark, Pin, TriangleAlert, Vote, Wallet, Wrench } from 'lucide-react';
import { useData } from '../context/AppContext';
import { Badge, Button, Card, EmptyState, PageHeader, PaymentBadge, StatCard, StatusBadge, UrgencyBadge } from '../components/ui';
import { categoryLabel, fmtMoney, fmtMonth, fmtMonthShort, timeAgo } from '../lib/labels';
import { balance, collectionStats, currentPayments, monthlySeries } from '../lib/selectors';
import { CURRENT_MONTH } from '../lib/dates';
import type { Page } from '../components/Layout';

interface Props { go: (p: Page) => void }

export default function Dashboard({ go }: Props) {
  const { role } = useData();
  return role === 'admin' ? <AdminDash go={go} /> : role === 'tenant' ? <TenantDash go={go} /> : <MaintDash go={go} />;
}

function AdminDash({ go }: Props) {
  const { db, user } = useData();
  const stats = collectionStats(db);
  const openIssues = db.issues.filter((i) => i.status !== 'done');
  const activePolls = db.polls.filter((p) => !p.closed);
  const series = monthlySeries(db).map((s) => ({ ...s, name: fmtMonthShort(s.month) }));

  const urgent: { icon: typeof Wallet; text: string; page: Page; tone: 'red' | 'orange' }[] = [];
  const unprioritized = db.issues.filter((i) => i.status !== 'done' && !i.urgency);
  if (unprioritized.length) urgent.push({ icon: Flag, text: `${unprioritized.length} תקלות חדשות ממתינות לקביעת דחיפות`, page: 'issues', tone: 'red' });
  const unassigned = db.issues.filter((i) => i.status === 'open');
  const highOpen = unassigned.filter((i) => i.urgency === 'high').length;
  if (unassigned.length) urgent.push({ icon: TriangleAlert, text: `${unassigned.length} תקלות ממתינות לשיוך${highOpen ? ` (${highOpen} דחופות)` : ''}`, page: 'issues', tone: highOpen ? 'red' : 'orange' });
  if (stats.late) urgent.push({ icon: Wallet, text: `${stats.late} דירות באיחור בתשלום`, page: 'finance', tone: 'red' });
  const highAssigned = openIssues.filter((i) => i.urgency === 'high' && i.status !== 'open');
  if (highAssigned.length) urgent.push({ icon: AlertTriangle, text: `${highAssigned.length} תקלות בדחיפות גבוהה בטיפול`, page: 'issues', tone: 'orange' });
  const ending = activePolls.filter((p) => new Date(p.endsAt).getTime() - Date.now() < 9 * 86400000);
  if (ending.length) urgent.push({ icon: Vote, text: `${ending.length} הצבעות מסתיימות בקרוב`, page: 'community', tone: 'orange' });

  return (
    <>
      <PageHeader title={`שלום, ${user.name.split(' ')[0]} 👋`} subtitle={`סקירה ניהולית · ${fmtMonth(CURRENT_MONTH)}`} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="אחוז גבייה חודשי" value={`${stats.pct}%`} hint={`${fmtMoney(stats.paid)} מתוך ${fmtMoney(stats.total)}`} icon={CheckCircle2} tone="green" />
        <StatCard label="יתרת קופה" value={fmtMoney(balance(db))} icon={Landmark} />
        <StatCard label="תקלות פתוחות" value={String(openIssues.length)} hint={`${db.issues.filter((i) => i.status === 'open').length} ממתינות לשיוך`} icon={TriangleAlert} tone="orange" />
        <StatCard label="הצבעות פעילות" value={String(activePolls.length)} icon={Vote} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 sm:p-5 lg:col-span-2">
          <h3 className="mb-3 font-semibold">הכנסות מול הוצאות</h3>
          <div className="h-64" dir="ltr">
            <ResponsiveContainer>
              <AreaChart data={series} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity={0.3} /><stop offset="100%" stopColor="#10b981" stopOpacity={0} /></linearGradient>
                  <linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} /><stop offset="100%" stopColor="#6366f1" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `${v / 1000}K`} />
                <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', direction: 'rtl' }} />
                <Legend />
                <Area type="monotone" dataKey="income" name="הכנסות" stroke="#10b981" strokeWidth={2.5} fill="url(#gi)" />
                <Area type="monotone" dataKey="expense" name="הוצאות" stroke="#6366f1" strokeWidth={2.5} fill="url(#ge)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-4 sm:p-5">
          <h3 className="mb-3 font-semibold">פעולות דחופות</h3>
          {urgent.length === 0 ? <EmptyState icon={CheckCircle2} title="הכל בשליטה" text="אין פעולות דחופות כרגע." /> : (
            <ul className="space-y-2">
              {urgent.map((u, i) => (
                <li key={i}>
                  <button onClick={() => go(u.page)} className="group flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-right transition hover:border-indigo-200 hover:bg-indigo-50/40">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${u.tone === 'red' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}><u.icon size={17} /></span>
                    <span className="flex-1 text-sm font-medium">{u.text}</span>
                    <ArrowLeft size={16} className="text-slate-300 transition group-hover:-translate-x-1 group-hover:text-indigo-500" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function TenantDash({ go }: Props) {
  const { db, user } = useData();
  const unit = db.units.find((u) => u.id === user.unitId)!;
  const mine = currentPayments(db).find((p) => p.unitId === unit.id);
  const pinned = db.announcements.filter((a) => a.pinned);
  const recent = [...db.issues].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  return (
    <>
      <PageHeader title={`שלום, ${user.name.split(' ')[0]} 👋`} subtitle={`דירה ${unit.number} · קומה ${unit.floor}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">ועד בית – {fmtMonth(CURRENT_MONTH)}</h3>{mine && <PaymentBadge status={mine.status} />}</div>
          <p className="text-3xl font-bold">{fmtMoney(unit.monthlyFee)}</p>
          <Button className="mt-4 w-full" icon={CreditCard} variant={mine?.status === 'paid' ? 'secondary' : 'primary'} onClick={() => go('finance')}>{mine?.status === 'paid' ? 'צפייה בתשלומים' : 'לתשלום'}</Button>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><Pin size={16} className="text-indigo-500" />הודעות נעוצות</h3>
          {pinned.length === 0 ? <p className="text-sm text-slate-400">אין הודעות נעוצות.</p> : (
            <ul className="space-y-2">
              {pinned.map((a) => (
                <li key={a.id} className={`rounded-xl p-3 text-sm ${a.urgent ? 'bg-red-50' : 'bg-slate-50'}`}>
                  <p className="font-semibold">{a.title}</p><p className="mt-0.5 text-slate-600">{a.body}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card className="mt-4 p-5">
        <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">תקלות אחרונות בבניין</h3><Button size="sm" variant="ghost" onClick={() => go('issues')}>הכל</Button></div>
        <ul className="divide-y divide-slate-50">
          {recent.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div><p className="text-sm font-medium">{i.title}</p><p className="text-xs text-slate-400">{categoryLabel[i.category]} · {timeAgo(i.createdAt)}</p></div>
              <StatusBadge status={i.status} />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function MaintDash({ go }: Props) {
  const { db, user } = useData();
  const rank = { high: 0, medium: 1, low: 2 };
  const mine = db.issues.filter((i) => i.assignedTo === user.id);
  const pending = mine.filter((i) => i.status !== 'done').sort((a, b) => rank[a.urgency ?? 'low'] - rank[b.urgency ?? 'low']);
  const done = mine.filter((i) => i.status === 'done');
  const poolCount = db.issues.filter((i) => i.status === 'open' && !i.assignedTo).length;
  return (
    <>
      <PageHeader title={`שלום, ${user.name.split(' ')[0]} 👋`} subtitle={user.title} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="ממתינות" value={String(pending.filter((i) => i.status === 'assigned').length)} icon={TriangleAlert} tone="orange" />
        <StatCard label="בטיפול" value={String(pending.filter((i) => i.status === 'in_progress').length)} icon={Wrench} />
        <StatCard label="הושלמו" value={String(done.length)} icon={CheckCircle2} tone="green" />
      </div>
      <Card className="p-5">
        <h3 className="mb-3 font-semibold">ממתינות לטיפול – לפי דחיפות</h3>
        {pending.length === 0 ? <EmptyState icon={CheckCircle2} title="אין משימות פתוחות" text="כל הכבוד! אין תקלות שממתינות לך." /> : (
          <ul className="divide-y divide-slate-50">
            {pending.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div><p className="text-sm font-medium">{i.title}</p><p className="text-xs text-slate-400">{i.location} · {categoryLabel[i.category]}</p></div>
                <div className="flex gap-1.5"><UrgencyBadge urgency={i.urgency} /><StatusBadge status={i.status} /></div>
              </li>
            ))}
          </ul>
        )}
        {pending.length > 0 && <Button className="mt-3 w-full" variant="secondary" onClick={() => go('issues')}>למשימות ועדכון סטטוס</Button>}
        {poolCount > 0 && (
          <button onClick={() => go('issues')} className="mt-3 flex w-full items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50">
            <span>{poolCount} תקלות פתוחות מחכות למי שייקח אותן</span><ArrowLeft size={16} />
          </button>
        )}
      </Card>
      <p className="mt-3 text-center text-xs text-slate-400"><Badge>הצגה ממוקדת: רק תקלות ששויכו אליך</Badge></p>
    </>
  );
}
