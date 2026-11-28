import { useState, type FormEvent } from 'react';
import { BarChart3, CheckCircle2, Megaphone, Pin, PinOff, Plus, Trash2, Vote, X } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Field, Modal, PageHeader, ProgressBar } from '../components/ui';
import { fmtDate } from '../lib/labels';
import { pollResults } from '../lib/selectors';
import type { Announcement, Poll } from '../types';

export default function Community() {
  const { db, role } = useData();
  const [tab, setTab] = useState<'polls' | 'board'>('polls');
  const [modal, setModal] = useState<'poll' | 'post' | null>(null);
  const isAdmin = role === 'admin';
  const activeCount = db.polls.filter((p) => !p.closed).length;

  return (
    <>
      <PageHeader title="הצבעות ולוח מודעות" subtitle="החלטות משותפות והודעות לדיירים"
        action={isAdmin && <Button icon={Plus} onClick={() => setModal(tab === 'polls' ? 'poll' : 'post')}>{tab === 'polls' ? 'סקר חדש' : 'מודעה חדשה'}</Button>} />
      <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-medium">
        {([['polls', `הצבעות (${activeCount} פעילות)`], ['board', 'לוח מודעות']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-2 transition ${tab === k ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>{l}</button>
        ))}
      </div>
      {tab === 'polls' ? <Polls /> : <Board />}
      {modal === 'poll' && <PollModal onClose={() => setModal(null)} />}
      {modal === 'post' && <PostModal onClose={() => setModal(null)} />}
    </>
  );
}

function Polls() {
  const { db } = useData();
  if (!db.polls.length) return <EmptyState icon={Vote} title="אין הצבעות" text="הוועד יוכל ליצור כאן סקרים והחלטות." />;
  const sorted = [...db.polls].sort((a, b) => Number(a.closed) - Number(b.closed) || b.createdAt.localeCompare(a.createdAt));
  return <div className="grid gap-4 lg:grid-cols-2">{sorted.map((p) => <PollCard key={p.id} poll={p} />)}</div>;
}

function PollCard({ poll }: { poll: Poll }) {
  const { db, role, user, run, toast } = useData();
  const res = pollResults(db, poll.id);
  const myUnit = role === 'tenant' ? user.unitId : undefined;
  const myVote = myUnit ? poll.myVotes[myUnit] : undefined;
  const showResults = poll.closed || role !== 'tenant' || !!myVote;
  const [choice, setChoice] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);

  async function submit() {
    if (!myUnit || !choice) return;
    const r = await api.vote(poll.id, myUnit, choice);
    await run(Promise.resolve(r.db));
    if (r.ok) toast('ההצבעה נקלטה, תודה!'); else toast(r.error ?? 'ההצבעה נכשלה', 'error');
  }

  return (
    <Card className="p-5">
      <div className="mb-1 flex items-start justify-between gap-2">
        <h3 className="text-lg font-bold">{poll.title}</h3>
        {poll.closed ? <Badge>הסתיימה</Badge> : <Badge tone="green">פעילה</Badge>}
      </div>
      <p className="mb-4 text-sm text-slate-500">{poll.description}</p>

      {!showResults ? (
        <div className="space-y-2">
          {poll.options.map((o) => (
            <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${choice === o.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}>
              <input type="radio" name={poll.id} className="accent-indigo-600" checked={choice === o.id} onChange={() => setChoice(o.id)} />{o.text}
            </label>
          ))}
          <Button className="mt-2 w-full" disabled={!choice} onClick={submit} icon={Vote}>שליחת הצבעה (דירה {db.units.find((u) => u.id === myUnit)?.number})</Button>
        </div>
      ) : (
        <div className="space-y-3">
          {res.options.map((o) => (
            <div key={o.id}>
              <div className="mb-1 flex justify-between text-sm"><span className="flex items-center gap-1.5">{myVote === o.id && <CheckCircle2 size={14} className="text-indigo-600" />}{o.text}</span><span className="font-semibold">{o.pct}% <span className="font-normal text-slate-400">({o.count})</span></span></div>
              <ProgressBar pct={o.pct} />
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-slate-50 pt-3 text-xs text-slate-400">
        <span className="flex items-center gap-1"><BarChart3 size={13} />{res.total} מצביעים · השתתפות {res.participation}%</span>
        <span>{poll.closed ? 'נסגרה' : `עד ${fmtDate(poll.endsAt)}`}</span>
      </div>
      {role === 'admin' && (
        <div className="mt-3 flex gap-2">
          {!poll.closed && <Button size="sm" variant="secondary" onClick={async () => { await run(api.closePoll(poll.id)); toast('ההצבעה נסגרה', 'info'); }}>סגירת הצבעה</Button>}
          <Button size="sm" variant="danger" icon={Trash2} onClick={() => setConfirmDel(true)}>מחיקת סקר</Button>
        </div>
      )}
      {confirmDel && (
        <ConfirmDialog title="מחיקת סקר" confirmLabel="מחק סקר" onClose={() => setConfirmDel(false)}
          text={`למחוק את הסקר "${poll.title}"? ${res.total ? `יימחקו גם ${res.total} ההצבעות שנקלטו. ` : ''}הפעולה אינה הפיכה.`}
          onConfirm={async () => { await run(api.deletePoll(poll.id)); toast('הסקר נמחק', 'info'); }} />
      )}
      {myVote && !poll.closed && <p className="mt-3 text-xs font-medium text-emerald-600">✓ הצבעת בסקר זה – ניתן להצביע פעם אחת לדירה</p>}
    </Card>
  );
}

function Board() {
  const { db, role } = useData();
  const list = [...db.announcements].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  if (!list.length) return <EmptyState icon={Megaphone} title="לוח המודעות ריק" text="הודעות מהוועד יופיעו כאן." />;
  return <div className="space-y-3">{list.map((a) => <Post key={a.id} a={a} admin={role === 'admin'} />)}</div>;
}

function Post({ a, admin }: { a: Announcement; admin: boolean }) {
  const { run, toast } = useData();
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Card className={`p-4 sm:p-5 ${a.urgent ? 'border-red-200 bg-red-50/30' : a.pinned ? 'border-indigo-100' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{a.title}</h3>
            {a.pinned && <Badge tone="indigo"><Pin size={11} />נעוץ</Badge>}
            {a.urgent && <Badge tone="red">דחוף</Badge>}
          </div>
          <p className="text-sm leading-relaxed text-slate-600">{a.body}</p>
          <p className="mt-2 text-xs text-slate-400">{a.author} · {fmtDate(a.createdAt)}</p>
        </div>
        {admin && (
          <div className="flex shrink-0 gap-1">
            <button aria-label={a.pinned ? 'בטל נעיצה' : 'נעץ'} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
              onClick={async () => { await run(api.togglePin(a.id)); toast(a.pinned ? 'הנעיצה בוטלה' : 'ההודעה ננעצה', 'info'); }}>{a.pinned ? <PinOff size={16} /> : <Pin size={16} />}</button>
            <button aria-label="מחק" className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
              onClick={() => setConfirmDel(true)}><Trash2 size={16} /></button>
          </div>
        )}
      </div>
      {confirmDel && (
        <ConfirmDialog title="מחיקת מודעה" confirmLabel="מחק מודעה" onClose={() => setConfirmDel(false)}
          text={`למחוק את המודעה "${a.title}"? היא תוסר מלוח המודעות של כל הדיירים.`}
          onConfirm={async () => { await run(api.deleteAnnouncement(a.id)); toast('המודעה נמחקה', 'info'); }} />
      )}
    </Card>
  );
}

function PollModal({ onClose }: { onClose: () => void }) {
  const { run, toast } = useData();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [options, setOptions] = useState(['בעד', 'נגד']);
  const [endsAt, setEndsAt] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (!title.trim()) return toast('נא להזין כותרת', 'error');
    if (opts.length < 2) return toast('נדרשות לפחות שתי אפשרויות', 'error');
    await run(api.createPoll({ title: title.trim(), description: description.trim(), options: opts, endsAt }));
    toast('הסקר נוצר ופתוח להצבעה');
    onClose();
  }
  return (
    <Modal title="יצירת סקר חדש" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="נושא ההצבעה *"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="למשל: צביעת חדר המדרגות" /></Field>
        <Field label="תיאור"><textarea className="input min-h-20" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <Field label="אפשרויות">
          <div className="space-y-2">
            {options.map((o, i) => (
              <div key={i} className="flex gap-2">
                <input className="input" value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`אפשרות ${i + 1}`} />
                {options.length > 2 && <button type="button" aria-label="הסר" onClick={() => setOptions(options.filter((_, j) => j !== i))} className="rounded-xl px-2 text-slate-400 hover:bg-slate-100"><X size={16} /></button>}
              </div>
            ))}
            {options.length < 6 && <Button type="button" size="sm" variant="ghost" icon={Plus} onClick={() => setOptions([...options, ''])}>הוספת אפשרות</Button>}
          </div>
        </Field>
        <Field label="תאריך סיום"><input className="input" type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>ביטול</Button><Button type="submit">פרסום סקר</Button></div>
      </form>
    </Modal>
  );
}

function PostModal({ onClose }: { onClose: () => void }) {
  const { user, run, toast } = useData();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [urgent, setUrgent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return toast('נא למלא כותרת ותוכן', 'error');
    await run(api.addAnnouncement({ title: title.trim(), body: body.trim(), pinned: pinned || urgent, urgent, author: user.name }));
    toast('המודעה פורסמה');
    onClose();
  }
  return (
    <Modal title="מודעה חדשה" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="כותרת *"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></Field>
        <Field label="תוכן *"><textarea className="input min-h-28" value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-5 text-sm">
          <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />נעץ בראש הלוח</label>
          <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-red-600" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />סמן כדחוף</label>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>ביטול</Button><Button type="submit">פרסום</Button></div>
      </form>
    </Modal>
  );
}
