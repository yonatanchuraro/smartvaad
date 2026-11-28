import { useState, type FormEvent } from 'react';
import { Check, Circle, Eye, EyeOff, Pencil, Plus, Power, Search, Shield, Trash2, UserRound, Users, Wrench } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader } from '../components/ui';
import type { Account, Role } from '../types';
import { passwordRules, validateEmail, validatePassword } from '../lib/validation';

const roleLabel: Record<Role, string> = { admin: 'מנהל ועד', tenant: 'דייר', maintenance: 'צוות אחזקה' };
const roleIcon = { admin: Shield, tenant: UserRound, maintenance: Wrench };
const roleTone = { admin: 'indigo', tenant: 'blue', maintenance: 'orange' } as const;

export default function UsersPage() {
  const { db, user, run, toast } = useData();
  const [filter, setFilter] = useState<'' | Role>('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);

  const list = db.accounts
    .filter((a) => (!filter || a.role === filter) && (!q.trim() || `${a.name} ${a.email}`.toLowerCase().includes(q.trim().toLowerCase())));

  async function toggle(a: Account) {
    const r = await api.setAccountActive(a.id, !a.active);
    await run(Promise.resolve(r.db));
    if (r.error) toast(r.error, 'error'); else toast(a.active ? `${a.name} הושבת` : `${a.name} הופעל`, 'info');
  }

  async function remove(a: Account) {
    const r = await api.deleteAccount(a.id);
    await run(Promise.resolve(r.db));
    if (r.error) toast(r.error, 'error'); else toast(`${a.name} נמחק`, 'info');
  }

  return (
    <>
      <PageHeader title="ניהול משתמשים" subtitle={`${db.accounts.length} משתמשים · ${db.accounts.filter((a) => a.active).length} פעילים`}
        action={<Button icon={Plus} onClick={() => setEditing('new')}>משתמש חדש</Button>} />

      <Card className="mb-4 grid gap-2.5 p-3 sm:grid-cols-3 sm:p-4">
        <div className="relative sm:col-span-2">
          <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input pr-9" placeholder="חיפוש לפי שם או אימייל…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש" />
        </div>
        <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as '' | Role)} aria-label="תפקיד">
          <option value="">כל התפקידים</option>{(Object.keys(roleLabel) as Role[]).map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
        </select>
      </Card>

      {list.length === 0 ? <EmptyState icon={Users} title="לא נמצאו משתמשים" text="נסו לשנות את החיפוש או הוסיפו משתמש חדש." /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((a) => {
            const Icon = roleIcon[a.role];
            const unit = db.units.find((u) => u.id === a.unitId);
            const self = a.id === user.id;
            return (
              <Card key={a.id} className={`p-4 ${a.active ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-semibold">{a.name}</h3>
                      {self && <Badge tone="green">אתה</Badge>}
                      {!a.active && <Badge tone="red">מושבת</Badge>}
                    </div>
                    <p dir="ltr" className="truncate text-right text-xs text-slate-500">{a.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Badge tone={roleTone[a.role]}>{roleLabel[a.role]}</Badge>
                      {unit && <Badge>דירה {unit.number}</Badge>}
                      {a.title && a.role !== 'tenant' && <Badge>{a.title}</Badge>}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-1.5 border-t border-slate-50 pt-3">
                  <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(a)}>עריכה</Button>
                  {!self && <Button size="sm" variant="secondary" icon={Power} onClick={() => toggle(a)}>{a.active ? 'השבתה' : 'הפעלה'}</Button>}
                  {!self && <Button size="sm" variant="danger" icon={Trash2} onClick={() => setDeleting(a)}>מחיקה</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {deleting && (
        <ConfirmDialog title="מחיקת משתמש" confirmLabel="מחק משתמש" onClose={() => setDeleting(null)}
          text={`למחוק את ${deleting.name}? ${deleting.role === 'maintenance' ? 'תקלות פתוחות ששויכו אליו יחזרו למאגר הפתוחות. ' : ''}הפעולה אינה הפיכה.`}
          onConfirm={() => remove(deleting)} />
      )}
      {editing && <AccountModal account={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AccountModal({ account, onClose }: { account?: Account; onClose: () => void }) {
  const { db, run, toast } = useData();
  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [role, setRole] = useState<Role>(account?.role ?? 'tenant');
  const [unitId, setUnitId] = useState(account?.unitId ?? '');
  const [title, setTitle] = useState(account?.title ?? '');

  const pwChanged = !account || password.length > 0; // when editing, an empty field keeps the current password
  const rules = passwordRules(password, { email, name });
  const emailErr0 = email ? validateEmail(email) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast('נא להזין שם', 'error');
    const emailErr = validateEmail(email);
    if (emailErr) return toast(emailErr, 'error');
    if (pwChanged) {
      const pwErr = validatePassword(password, { email, name });
      if (pwErr) return toast(pwErr, 'error');
    }
    if (role === 'tenant' && !unitId) return toast('יש לבחור דירה לדייר', 'error');
    const r = await api.saveAccount({
      id: account?.id, name, email, password, role, unitId: role === 'tenant' ? unitId : undefined,
      title: role === 'tenant' ? undefined : title.trim() || roleLabel[role],
    });
    await run(Promise.resolve(r.db));
    if (r.error) return toast(r.error, 'error');
    toast(account ? 'המשתמש עודכן' : `המשתמש ${name} נוצר – אפשר להתחבר מיד`);
    onClose();
  }

  return (
    <Modal title={account ? 'עריכת משתמש' : 'משתמש חדש'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="תפקיד">
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(roleLabel) as Role[]).map((r) => (
              <button type="button" key={r} disabled={!!account} onClick={() => setRole(r)}
                className={`rounded-xl border px-2 py-2 text-sm font-medium transition ${role === r ? 'border-indigo-400 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{roleLabel[r]}</button>
            ))}
          </div>
        </Field>
        <Field label="שם מלא *"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="אימייל *"><input className={`input text-left ${emailErr0 ? 'border-red-300' : ''}`} dir="ltr" type="email" disabled={!!account} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!emailErr0} />{emailErr0 && <p className="mt-1 text-xs text-red-600">{emailErr0}</p>}</Field>
          <Field label={account ? 'סיסמה חדשה (אופציונלי)' : 'סיסמה *'}>
            <div className="relative">
              <input className="input pl-10 text-left" dir="ltr" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" aria-label="הצג/הסתר סיסמה" onClick={() => setShow(!show)} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </Field>
        </div>
        {pwChanged && (
          <ul className="grid gap-1 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-2" aria-label="דרישות סיסמה">
            {rules.map((r) => (
              <li key={r.id} className={`flex items-center gap-1.5 ${r.ok ? 'text-emerald-600' : 'text-slate-500'}`}>
                {r.ok ? <Check size={13} /> : <Circle size={11} />}{r.label}
              </li>
            ))}
          </ul>
        )}
        {role === 'tenant' ? (
          <Field label="דירה *">
            <select className="input" disabled={!!account} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">בחרו דירה…</option>{db.units.map((u) => <option key={u.id} value={u.id}>דירה {u.number} – קומה {u.floor}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="תפקיד / התמחות"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={role === 'maintenance' ? 'למשל: אינסטלטור' : 'למשל: גזבר הוועד'} /></Field>
        )}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>ביטול</Button><Button type="submit">{account ? 'שמירה' : 'יצירת משתמש'}</Button></div>
      </form>
    </Modal>
  );
}
