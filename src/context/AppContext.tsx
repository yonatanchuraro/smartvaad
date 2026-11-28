import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Account, DB, Role } from '../types';
import { api, loadAccess, setContext, type BuildingAccess } from '../services/api';
import { supabase } from '../lib/supabase';

export type ToastKind = 'success' | 'error' | 'info';
export interface Toast { id: number; kind: ToastKind; text: string }

/** Thrown by run() after the error was already shown as a toast – callers just stop. */
export class HandledError extends Error {}

interface Ctx {
  db: DB | null;
  user: Account | null;
  role: Role;
  /** auth state: 'loading' until the session and memberships were read */
  status: 'loading' | 'signed-out' | 'no-access' | 'ready';
  buildings: BuildingAccess[];
  building: BuildingAccess | null;
  setBuilding: (id: string) => void;
  toasts: Toast[];
  toast: (text: string, kind?: ToastKind) => void;
  dismissToast: (id: number) => void;
  /** Runs a service call and stores the resulting DB. Errors become a toast. */
  run: (p: Promise<DB>) => Promise<DB>;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => void;
}

const AppCtx = createContext<Ctx | null>(null);
const BUILDING_KEY = 'smartvaad:building';

const authError = (m: string) =>
  /invalid login/i.test(m) ? 'אימייל או סיסמה שגויים'
  : /email not confirmed/i.test(m) ? 'האימייל טרם אומת'
  : /rate limit|too many/i.test(m) ? 'יותר מדי ניסיונות – נסו שוב בעוד דקה'
  : /fetch|network/i.test(m) ? 'אין חיבור לשרת'
  : 'ההתחברות נכשלה';

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<{ name: string; email: string } | null>(null);
  const [buildings, setBuildings] = useState<BuildingAccess[]>([]);
  const [accessLoaded, setAccessLoaded] = useState(false);
  const [buildingId, setBuildingId] = useState<string | null>(null);
  const [db, setDb] = useState<DB | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dbRef = useRef<DB | null>(null);
  dbRef.current = db;

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((text: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, kind, text }]);
    setTimeout(() => dismissToast(id), 3800);
  }, [dismissToast]);

  // ---- auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---- memberships / buildings for the signed-in user
  const userId = session?.user.id;
  useEffect(() => {
    setDb(null); setBuildings([]); setAccessLoaded(false); setBuildingId(null); setContext(null);
    if (!userId) return;
    let cancelled = false;
    loadAccess(userId)
      .then((a) => {
        if (cancelled) return;
        setProfile({ name: a.name, email: a.email });
        setBuildings(a.access);
        let saved: string | null = null;
        try { saved = localStorage.getItem(BUILDING_KEY); } catch { /* ignore */ }
        setBuildingId(a.access.find((b) => b.id === saved)?.id ?? a.access[0]?.id ?? null);
        setAccessLoaded(true);
      })
      .catch((e) => { if (!cancelled) { toast(`טעינת ההרשאות נכשלה: ${e.message}`, 'error'); setAccessLoaded(true); } });
    return () => { cancelled = true; };
  }, [userId, toast]);

  const building = useMemo(() => buildings.find((b) => b.id === buildingId) ?? null, [buildings, buildingId]);

  const reload = useCallback(async () => {
    try { setDb(await api.load()); } catch (e) { toast(`טעינת הנתונים נכשלה: ${(e as Error).message}`, 'error'); }
  }, [toast]);

  // ---- data for the active building
  useEffect(() => {
    setDb(null);
    if (!session || !building) { setContext(null); return; }
    setContext({ userId: session.user.id, userName: profile?.name ?? '', buildingId: building.id, orgId: building.orgId, role: building.role });
    reload();
  }, [session, building, profile, reload]);

  // ---- realtime: new issues / notifications / announcements appear on every device
  useEffect(() => {
    if (!building || !session) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(reload, 400); };
    const f = `building_id=eq.${building.id}`;
    const ch = supabase.channel(`smartvaad-${building.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issues', filter: f }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: f }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements', filter: f }, refresh)
      .subscribe();
    return () => { clearTimeout(timer); supabase.removeChannel(ch); };
  }, [building, session, reload]);

  const run = useCallback(async (p: Promise<DB>) => {
    try {
      const next = await p;
      setDb(next);
      return next;
    } catch (e) {
      toast((e as Error).message || 'הפעולה נכשלה', 'error');
      throw new HandledError((e as Error).message);
    }
  }, [toast]);

  const login = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    return error ? authError(error.message) : null;
  }, []);

  const logout = useCallback(() => { supabase.auth.signOut(); }, []);

  const setBuilding = useCallback((id: string) => {
    setBuildingId(id);
    try { localStorage.setItem(BUILDING_KEY, id); } catch { /* ignore */ }
  }, []);

  const user = useMemo<Account | null>(() => {
    if (!session || !building) return null;
    return { id: session.user.id, name: profile?.name || session.user.email || '', email: profile?.email ?? session.user.email ?? '', role: building.role, unitId: building.unitId, title: building.title, active: true };
  }, [session, building, profile]);

  const status: Ctx['status'] = session === undefined ? 'loading' : session === null ? 'signed-out' : !accessLoaded ? 'loading' : !building ? 'no-access' : 'ready';

  const value = useMemo<Ctx>(
    () => ({ db, user, role: user?.role ?? 'tenant', status, buildings, building, setBuilding, toasts, toast, dismissToast, run, login, logout }),
    [db, user, status, buildings, building, setBuilding, toasts, toast, dismissToast, run, login, logout],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside AppProvider');
  return c;
}

/** Same as useApp but guarantees db + user exist (used under the auth/loading gate). */
export function useData() {
  const c = useApp();
  return { ...c, db: c.db as DB, user: c.user as Account, building: c.building as BuildingAccess };
}
