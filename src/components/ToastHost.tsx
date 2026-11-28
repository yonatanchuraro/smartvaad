import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cx } from './ui';

const icons = { success: CheckCircle2, error: XCircle, info: Info };
const colors = { success: 'text-emerald-500', error: 'text-red-500', info: 'text-indigo-500' };

export default function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => {
        const Icon = icons[t.kind];
        return (
          <button key={t.id} onClick={() => dismissToast(t.id)}
            className="pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-slate-100 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-xl animate-slide-in">
            <Icon size={18} className={cx('shrink-0', colors[t.kind])} />{t.text}
          </button>
        );
      })}
    </div>
  );
}
