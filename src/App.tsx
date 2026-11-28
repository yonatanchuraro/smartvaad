import { useEffect, useState } from 'react';
import { Building2, LogOut, TriangleAlert } from 'lucide-react';
import { useApp } from './context/AppContext';
import { isConfigured } from './lib/supabase';
import Layout, { navFor, type Page } from './components/Layout';
import ToastHost from './components/ToastHost';
import { Button, Card } from './components/ui';
import Dashboard from './pages/Dashboard';
import Issues from './pages/Issues';
import Finance from './pages/Finance';
import Community from './pages/Community';
import Login from './pages/Login';
import UsersPage from './pages/Users';

function Splash() {
  return <div className="grid h-full place-items-center text-indigo-600"><Building2 className="animate-pulse" size={40} /></div>;
}

function Message({ title, text, logout }: { title: string; text: string; logout?: () => void }) {
  return (
    <div className="grid min-h-full place-items-center px-4">
      <Card className="max-w-md p-6 text-center">
        <TriangleAlert className="mx-auto mb-3 text-amber-500" size={32} />
        <h1 className="text-lg font-bold">{title}</h1>
        <p className="mt-2 text-sm text-slate-500">{text}</p>
        {logout && <Button className="mt-4" variant="secondary" icon={LogOut} onClick={logout}>התנתקות</Button>}
      </Card>
    </div>
  );
}

export default function App() {
  const { db, role, status, logout } = useApp();
  const [page, setPage] = useState<Page>('dashboard');

  // If the current role has no access to the page (e.g. after switching building), fall back to the dashboard.
  useEffect(() => {
    if (!navFor(role).some((n) => n.page === page)) setPage('dashboard');
  }, [role, page]);

  if (!isConfigured) return <Message title="חסרה הגדרת חיבור" text="יש למלא VITE_SUPABASE_URL ו-VITE_SUPABASE_KEY בקובץ .env.local ולהפעיל מחדש את השרת." />;
  if (status === 'loading') return <Splash />;
  if (status === 'signed-out') return <><Login /><ToastHost /></>;
  if (status === 'no-access') return <Message title="אין גישה" text="המשתמש הושבת או שאינו משויך לאף בניין. פנו למנהל הוועד או לחברת הניהול." logout={logout} />;
  if (!db) return <Splash />;

  return (
    <Layout page={page} setPage={setPage}>
      {page === 'dashboard' && <Dashboard go={setPage} />}
      {page === 'issues' && <Issues />}
      {page === 'finance' && <Finance />}
      {page === 'community' && <Community />}
      {page === 'users' && <UsersPage />}
      <ToastHost />
    </Layout>
  );
}
