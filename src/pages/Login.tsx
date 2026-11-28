import { useState, type FormEvent } from 'react';
import { Building2, LogIn, Shield, UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { demoAccounts } from '../lib/demo';
import { Button, Card } from '../components/ui';
import { validateEmail } from '../lib/validation';

const icons: Record<string, LucideIcon> = { admin: Shield, tenant: UserRound, maintenance: Wrench };

export default function Login() {
  const { login, toast } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const emailErr = validateEmail(email);
    if (emailErr) return toast(emailErr, 'error');
    if (!password) return toast('נא להזין סיסמה', 'error');
    const err = await login(email, password);
    if (err) toast(err, 'error'); else toast('ברוכים הבאים ל-SmartVaad');
  }

  async function quick(a: (typeof demoAccounts)[number]) {
    const err = await login(a.email, a.password);
    if (err) toast(err, 'error'); else toast(`התחברת כ${a.label}`);
  }

  return (
    <div className="grid min-h-full place-items-center bg-gradient-to-br from-indigo-50 via-slate-50 to-white px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-500/30"><Building2 size={28} /></div>
          <h1 className="mt-3 text-2xl font-extrabold text-slate-900">SmartVaad</h1>
          <p className="text-sm text-slate-500">ניהול ועד בית ואחזקת מבנים</p>
        </div>
        <Card className="p-6">
          <form onSubmit={submit} className="space-y-4">
            <div><label className="label" htmlFor="email">אימייל</label>
              <input id="email" type="email" dir="ltr" className="input text-left" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@vaadflow.co.il" autoComplete="username" autoFocus /></div>
            <div><label className="label" htmlFor="pw">סיסמה</label>
              <input id="pw" type="password" dir="ltr" className="input text-left" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></div>
            <Button type="submit" icon={LogIn} className="w-full">התחברות</Button>
          </form>
        </Card>
        <div className="mt-5">
          <p className="mb-2 text-center text-xs font-medium text-slate-400">חשבונות הדגמה – לחצו להתחברות מהירה (סיסמה: 1234)</p>
          <div className="space-y-2">
            {demoAccounts.map((a) => {
              const Icon = icons[a.email.startsWith('tenant') || a.email.startsWith('shira') ? 'tenant' : a.email.startsWith('tech') || a.email.startsWith('noam') ? 'maintenance' : 'admin'];
              return (
                <button key={a.email} onClick={() => quick(a)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 text-right shadow-card transition hover:-translate-y-0.5 hover:border-indigo-200">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={19} /></span>
                  <span className="flex-1"><span className="block text-sm font-semibold">{a.label} <span className="text-xs font-normal text-slate-400">· {a.hint}</span></span><span dir="ltr" className="block text-right text-xs text-slate-400">{a.email}</span></span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
