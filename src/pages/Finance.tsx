import { useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BellRing, CheckCheck, CreditCard, Landmark, PartyPopper, Plus, Receipt, TrendingDown, TrendingUp } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, PaymentBadge, StatCard } from '../components/ui';
import { expenseCategories, fmtDate, fmtMoney, fmtMonth, fmtMonthShort } from '../lib/labels';
import { balance, collectionStats, currentPayments, expenseByCategory, monthlySeries } from '../lib/selectors';
import { CURRENT_MONTH } from '../lib/dates';

export const CHART_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#0ea5e9', '#8b5cf6'];

export default function Finance() {
  const { role } = useData();
  return role === 'admin' ? <AdminFinance /> : <TenantFinance />;
}

function Transparency() {
  const { db } = useData();
  const series = monthlySeries(db).map((s) => ({ ...s, name: fmtMonthShort(s.month) }));
  const cats = expenseByCategory(db);
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="p-4 sm:p-5 lg:col-span-3">
        <h3 className="mb-3 font-semibold">הכנסות מול הוצאות – 6 חודשים</h3>
        <div className="h-64" dir="ltr">
          <ResponsiveContainer>
            <BarChart data={series} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => `${v / 1000}K`} />
              <Tooltip formatter={(v) => fmtMoney(Number(v))} cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', direction: 'rtl' }} />
              <Legend />
              <Bar dataKey="income" name="הכנסות" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="expense" name="הוצאות" fill="#6366f1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card className="p-4 sm:p-5 lg:col-span-2">
        <h3 className="mb-3 font-semibold">התפלגות הוצאות</h3>
        <div className="h-52" dir="ltr">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={cats} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={2}>
                {cats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={{ borderRadius: 12, direction: 'rtl' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-2 space-y-1.5 text-sm">
          {cats.map((c, i) => (
            <li key={c.name} className="flex items-center justify-between">
              <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{c.name}</span>
              <span className="font-medium">{fmtMoney(c.value)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Ledger({ limit }: { limit?: number }) {
  const { db } = useData();
  const tx = [...db.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit ?? 1000);
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 p-4 font-semibold">יומן הכנסות והוצאות</div>
      {tx.length === 0 ? <div className="p-4"><EmptyState icon={Receipt} title="אין תנועות עדיין" /></div> : (
        <ul className="divide-y divide-slate-50">
          {tx.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3">
              <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.type === 'income' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
                {t.type === 'income' ? <TrendingUp size={17} /> : <TrendingDown size={17} />}
              </div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{t.description}</p><p className="text-xs text-slate-400">{t.category} · {fmtDate(t.date)}</p></div>
              <span className={`text-sm font-semibold ${t.type === 'income' ? 'text-emerald-600' : 'text-slate-800'}`}>{t.type === 'income' ? '+' : '−'}{fmtMoney(t.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AdminFinance() {
  const { db, run, toast } = useData();
  const [adding, setAdding] = useState(false);
  const stats = collectionStats(db);
  const rows = db.units.map((u) => ({ unit: u, p: db.payments.find((p) => p.unitId === u.id && p.month === CURRENT_MONTH)! })).filter((r) => r.p);

  async function markPaid(unitId: string, num: number) { await run(api.markPaid(unitId)); toast(`דירה ${num} סומנה כשולם`); }
  async function remind(unitId: string, name: string) { await run(api.sendReminder(unitId)); toast(`תזכורת תשלום נשלחה ל${name}`, 'info'); }
  async function remindAll() {
    const targets = rows.filter((r) => r.p.status !== 'paid');
    for (const r of targets) await run(api.sendReminder(r.unit.id));
    toast(`נשלחו ${targets.length} תזכורות`, 'info');
  }

  return (
    <>
      <PageHeader title="גבייה ותקציב" subtitle={`חודש ${fmtMonth(CURRENT_MONTH)}`} action={<Button icon={Plus} onClick={() => setAdding(true)}>הוצאה חדשה</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="אחוז גבייה" value={`${stats.pct}%`} hint={`${stats.paidCount} מתוך ${db.units.length} דירות`} icon={CheckCheck} tone="green" />
        <StatCard label="יתרת קופה" value={fmtMoney(balance(db))} icon={Landmark} />
        <StatCard label="באיחור" value={String(stats.late)} hint="דירות" icon={BellRing} tone="red" />
        <StatCard label="ממתינות" value={String(stats.pending)} hint="דירות" icon={CreditCard} tone="orange" />
      </div>

      <Card className="mb-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <h3 className="font-semibold">גבייה לפי דירות</h3>
          <Button size="sm" variant="secondary" icon={BellRing} onClick={remindAll} disabled={stats.late + stats.pending === 0}>תזכורת לכולם</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-right text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr><th className="px-4 py-2.5 font-medium">דירה</th><th className="px-4 py-2.5 font-medium">דייר</th><th className="px-4 py-2.5 font-medium">סכום</th><th className="px-4 py-2.5 font-medium">סטטוס</th><th className="px-4 py-2.5 font-medium">פעולות</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map(({ unit, p }) => (
                <tr key={unit.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2.5 font-semibold">{unit.number}</td>
                  <td className="px-4 py-2.5">{unit.tenantName}</td>
                  <td className="px-4 py-2.5">{fmtMoney(p.amount)}</td>
                  <td className="px-4 py-2.5"><PaymentBadge status={p.status} />{p.remindedAt && p.status !== 'paid' && <span className="mr-2 text-[11px] text-slate-400">נשלחה תזכורת</span>}</td>
                  <td className="px-4 py-2.5">
                    {p.status === 'paid' ? <span className="text-xs text-slate-400">שולם ב-{fmtDate(p.paidAt!)}</span> : (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="success" onClick={() => markPaid(unit.id, unit.number)}>סמן כשולם</Button>
                        <Button size="sm" variant="secondary" icon={BellRing} onClick={() => remind(unit.id, unit.tenantName)}>תזכורת</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mb-4"><Transparency /></div>
      <Ledger limit={15} />
      {adding && <ExpenseModal onClose={() => setAdding(false)} />}
    </>
  );
}

function ExpenseModal({ onClose }: { onClose: () => void }) {
  const { run, toast } = useData();
  const [category, setCategory] = useState(expenseCategories[0]);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!n || n <= 0) return toast('יש להזין סכום תקין', 'error');
    await run(api.addExpense({ category, amount: n, description: description.trim() || category, date }));
    toast(`הוצאה בסך ${fmtMoney(n)} נוספה`);
    onClose();
  }
  return (
    <Modal title="הוספת הוצאה" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="קטגוריה"><select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>{expenseCategories.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="סכום (₪)"><input className="input" type="number" min="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></Field>
          <Field label="תאריך"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="תיאור"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="למשל: חשבון חשמל נובמבר" /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>ביטול</Button><Button type="submit">הוספה</Button></div>
      </form>
    </Modal>
  );
}

function TenantFinance() {
  const { db, user, run, toast } = useData();
  const unit = db.units.find((u) => u.id === user.unitId)!;
  const mine = currentPayments(db).find((p) => p.unitId === unit.id);
  const history = db.payments.filter((p) => p.unitId === unit.id).sort((a, b) => b.month.localeCompare(a.month));
  const [paying, setPaying] = useState(false);

  async function pay() {
    setPaying(true);
    await new Promise((r) => setTimeout(r, 900)); // simulated payment gateway
    try { await run(api.payMyFee(unit.id)); } finally { setPaying(false); }
    toast('התשלום התקבל – תודה! 🎉');
  }

  return (
    <>
      <PageHeader title="תשלומים ושקיפות" subtitle={`דירה ${unit.number} · ${unit.tenantName}`} />
      <Card className="mb-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">ועד בית – {fmtMonth(CURRENT_MONTH)}</p>
            <p className="mt-1 text-3xl font-bold">{fmtMoney(unit.monthlyFee)}</p>
            <div className="mt-2">{mine && <PaymentBadge status={mine.status} />}</div>
          </div>
          {mine?.status === 'paid'
            ? <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"><PartyPopper size={18} />שולם – אין חוב פתוח</div>
            : <Button icon={CreditCard} onClick={pay} disabled={paying} className="px-6 py-3">{paying ? 'מעבד תשלום…' : 'שלם ועד בית'}</Button>}
        </div>
        <ul className="mt-5 divide-y divide-slate-50 border-t border-slate-100 text-sm">
          {history.slice(0, 6).map((p) => (
            <li key={p.id} className="flex items-center justify-between py-2.5"><span>{fmtMonth(p.month)}</span><span className="flex items-center gap-3"><span className="text-slate-500">{fmtMoney(p.amount)}</span><PaymentBadge status={p.status} /></span></li>
          ))}
        </ul>
      </Card>
      <h2 className="mb-3 mt-6 flex items-center gap-2 text-lg font-bold">שקיפות תקציבית של הבניין <Badge tone="indigo">לצפייה בלבד</Badge></h2>
      <div className="mb-4 grid grid-cols-2 gap-3"><StatCard label="יתרת קופה" value={fmtMoney(balance(db))} icon={Landmark} /><StatCard label="אחוז גבייה" value={`${collectionStats(db).pct}%`} icon={CheckCheck} tone="green" /></div>
      <div className="mb-4"><Transparency /></div>
      <Ledger limit={10} />
    </>
  );
}
