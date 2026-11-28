import type { ReactNode } from 'react';
import { Building2, Home, LogOut, MessageSquare, Users, TriangleAlert, Wallet, type LucideIcon } from 'lucide-react';
import { useApp, useData } from '../context/AppContext';
import type { Role } from '../types';
import { cx } from './ui';
import Notifications from './Notifications';

export type Page = 'dashboard' | 'issues' | 'finance' | 'community' | 'users';

interface NavItem { page: Page; label: string; icon: LucideIcon }
const nav: Record<Role, NavItem[]> = {
  admin: [
    { page: 'dashboard', label: 'דשבורד', icon: Home },
    { page: 'issues', label: 'תקלות', icon: TriangleAlert },
    { page: 'finance', label: 'גבייה ותקציב', icon: Wallet },
    { page: 'community', label: 'הצבעות ומודעות', icon: MessageSquare },
    { page: 'users', label: 'משתמשים', icon: Users },
  ],
  tenant: [
    { page: 'dashboard', label: 'הבית שלי', icon: Home },
    { page: 'issues', label: 'תקלות', icon: TriangleAlert },
    { page: 'finance', label: 'תשלומים', icon: Wallet },
    { page: 'community', label: 'הצבעות ומודעות', icon: MessageSquare },
  ],
  maintenance: [
    { page: 'dashboard', label: 'דשבורד', icon: Home },
    { page: 'issues', label: 'המשימות שלי', icon: TriangleAlert },
  ],
};

export const roleMeta: Record<Role, { label: string }> = {
  admin: { label: 'מנהל ועד' },
  tenant: { label: 'דייר' },
  maintenance: { label: 'צוות אחזקה' },
};

export function navFor(role: Role) { return nav[role]; }

function BuildingSwitcher() {
  const { buildings, building, setBuilding } = useApp();
  if (buildings.length < 2) return null;
  return (
    <select aria-label="בחירת בניין" value={building?.id} onChange={(e) => setBuilding(e.target.value)}
      className="max-w-[9.5rem] truncate rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 sm:max-w-none">
      {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
  );
}

export default function Layout({ page, setPage, children }: { page: Page; setPage: (p: Page) => void; children: ReactNode }) {
  const { role, user, building, logout } = useData();
  const items = nav[role];
  return (
    <div className="min-h-full">
      {/* Sidebar (desktop) – on the right in RTL */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 flex-col border-l border-slate-100 bg-white p-4 lg:flex">
        <div className="flex items-center gap-2.5 px-2 py-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 text-white shadow-lg shadow-indigo-500/30"><Building2 size={22} /></div>
          <div><p className="text-lg font-extrabold leading-none text-slate-900">SmartVaad</p><p className="mt-1 text-xs text-slate-400">ניהול ועד בית</p></div>
        </div>
        <nav className="mt-6 flex flex-col gap-1">
          {items.map(({ page: p, label, icon: Icon }) => (
            <button key={p} onClick={() => setPage(p)} aria-current={page === p ? 'page' : undefined}
              className={cx('flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                page === p ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50')}>
              <Icon size={19} />{label}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-indigo-600 font-bold text-white">{user.name[0]}</div>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{user.name}</p><p className="truncate text-xs text-slate-500">{user.title}</p></div>
          </div>
        </div>
      </aside>

      <div className="lg:mr-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-100 bg-white/80 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-600 text-white"><Building2 size={18} /></div>
            <span className="font-extrabold text-slate-900">SmartVaad</span>
          </div>
          <p className="hidden text-sm text-slate-500 lg:block">{building.orgName} · {building.name} · <span className="font-medium text-slate-700">{user.name}</span></p>
          <div className="flex items-center gap-2">
            {role === 'admin' && <Notifications key={user.id} go={setPage} />}
            <BuildingSwitcher />
            <button onClick={logout} aria-label="התנתקות" title="התנתקות" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-red-600"><LogOut size={18} /></button>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10">{children}</main>
      </div>

      {/* Bottom nav (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {items.map(({ page: p, label, icon: Icon }) => (
          <button key={p} onClick={() => setPage(p)} aria-current={page === p ? 'page' : undefined}
            className={cx('flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition', page === p ? 'text-indigo-600' : 'text-slate-400')}>
            <span className={cx('rounded-full px-4 py-1 transition', page === p && 'bg-indigo-50')}><Icon size={20} /></span>
            <span className="max-w-[5rem] truncate">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
