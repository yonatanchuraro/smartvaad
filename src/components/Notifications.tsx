import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { timeAgo } from '../lib/labels';
import type { Page } from './Layout';

/** Admin-only bell: pops a toast for every new issue and lists unread ones. */
export default function Notifications({ go }: { go: (p: Page) => void }) {
  const { db, run, toast } = useData();
  const [open, setOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  const unread = db.notifications.filter((n) => !n.read);

  useEffect(() => {
    if (seen.current === null) {
      // First render after login: summarize what is waiting.
      seen.current = new Set(db.notifications.map((n) => n.id));
      if (unread.length) toast(`יש ${unread.length} תקלות חדשות שממתינות לתיעדוף`, 'info');
      return;
    }
    unread.filter((n) => !seen.current!.has(n.id)).forEach((n) => { seen.current!.add(n.id); toast(`🔔 ${n.text}`, 'info'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.notifications]);

  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-label={`התראות (${unread.length})`} className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100">
        <Bell size={18} />
        {unread.length > 0 && <span className="absolute -left-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{unread.length}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl animate-pop">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-semibold">התראות</span>
              {unread.length > 0 && <button className="text-xs text-indigo-600 hover:underline" onClick={() => run(api.markNotificationsRead())}>סמן הכל כנקרא</button>}
            </div>
            {db.notifications.length === 0 ? <p className="p-6 text-center text-sm text-slate-400">אין התראות</p> : (
              <ul className="max-h-80 divide-y divide-slate-50 overflow-y-auto">
                {db.notifications.slice(0, 15).map((n) => (
                  <li key={n.id}>
                    <button className={`flex w-full items-start gap-2 px-4 py-3 text-right text-sm hover:bg-slate-50 ${n.read ? 'text-slate-400' : ''}`}
                      onClick={async () => { await run(api.markNotificationsRead(n.issueId)); setOpen(false); go('issues'); }}>
                      {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />}
                      <span className="flex-1"><span className="block">{n.text}</span><span className="text-xs text-slate-400">{timeAgo(n.createdAt)}{!n.read && ' · טרם תועדפה'}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
