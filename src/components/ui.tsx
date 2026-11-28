import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Trash2, X, type LucideIcon } from 'lucide-react';
import type { IssueStatus, PaymentStatus, Urgency } from '../types';
import { paymentLabel, statusLabel, urgencyLabel } from '../lib/labels';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cx('rounded-2xl border border-slate-100 bg-white shadow-card', className)}>{children}</div>;
}

type Tone = 'indigo' | 'green' | 'orange' | 'red' | 'slate' | 'blue';
const tones: Record<Tone, string> = {
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/15',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  orange: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/15',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/10',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/15',
};

export function Badge({ tone = 'slate', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset', tones[tone], className)}>{children}</span>;
}

export const StatusBadge = ({ status }: { status: IssueStatus }) => (
  <Badge tone={{ open: 'red', assigned: 'orange', in_progress: 'blue', done: 'green' }[status] as Tone}>{statusLabel[status]}</Badge>
);
export const UrgencyBadge = ({ urgency, unsetLabel }: { urgency?: Urgency; unsetLabel?: string }) =>
  urgency
    ? <Badge tone={{ low: 'slate', medium: 'orange', high: 'red' }[urgency] as Tone}>דחיפות {urgencyLabel[urgency]}</Badge>
    : unsetLabel ? <Badge tone="indigo">{unsetLabel}</Badge> : null;
export const PaymentBadge = ({ status }: { status: PaymentStatus }) => (
  <Badge tone={{ paid: 'green', late: 'red', pending: 'orange' }[status] as Tone}>{paymentLabel[status]}</Badge>
);

const btn = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm shadow-indigo-600/20',
  secondary: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50',
  ghost: 'text-slate-600 hover:bg-slate-100',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100',
};
export function Button({ variant = 'primary', size = 'md', icon: Icon, children, className, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof btn; size?: 'sm' | 'md'; icon?: LucideIcon }) {
  return (
    <button {...rest} className={cx(
      'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200',
      size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm', btn[variant], className)}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} />}{children}
    </button>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl animate-pop sm:rounded-3xl sm:p-6', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} aria-label="סגור" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center">
      <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-500"><Icon size={26} /></div>
      <p className="font-semibold text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

const statTones = { indigo: 'bg-indigo-50 text-indigo-600', green: 'bg-emerald-50 text-emerald-600', orange: 'bg-amber-50 text-amber-600', red: 'bg-red-50 text-red-600' };
export function StatCard({ label, value, hint, icon: Icon, tone = 'indigo' }: { label: string; value: string; hint?: string; icon: LucideIcon; tone?: keyof typeof statTones }) {
  return (
    <Card className="p-4 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-5">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{value}</p>
          {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
        </div>
        <div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', statTones[tone])}><Icon size={20} /></div>
      </div>
    </Card>
  );
}

export function ProgressBar({ pct, tone = 'indigo' }: { pct: number; tone?: 'indigo' | 'green' }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cx('h-full rounded-full transition-all duration-700', tone === 'green' ? 'bg-emerald-500' : 'bg-indigo-500')} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div><label className="label">{label}</label>{children}</div>;
}

export function ConfirmDialog({ title, text, confirmLabel = 'מחיקה', onConfirm, onClose }:
  { title: string; text: string; confirmLabel?: string; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate-600">{text}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>ביטול</Button>
        <Button className="!bg-red-600 !text-white hover:!bg-red-700" icon={Trash2} onClick={async () => { await onConfirm(); onClose(); }}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
