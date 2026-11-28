import { useState, type FormEvent } from 'react';
import { Camera, ImagePlus, Send, Trash2 } from 'lucide-react';
import { useData } from '../context/AppContext';
import { api } from '../services/api';
import { Button, Field, Modal } from '../components/ui';
import { categoryLabel } from '../lib/labels';
import { fileToDataUrl } from '../lib/image';
import CameraCapture from '../components/CameraCapture';
import type { IssueCategory } from '../types';

export default function IssueForm({ onClose }: { onClose: () => void }) {
  const { user, db, run, toast } = useData();
  const unit = db.units.find((u) => u.id === user.unitId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IssueCategory>('electric');
  const [location, setLocation] = useState('');
  const [image, setImage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast('יש לבחור קובץ תמונה', 'error');
    try { setImage(await fileToDataUrl(file)); } catch { toast('לא ניתן לטעון את התמונה', 'error'); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !location.trim()) return toast('נא למלא כותרת ומיקום', 'error');
    setBusy(true);
    await run(api.createIssue({
      title: title.trim(), description: description.trim(), category, location: location.trim(), image,
      reportedBy: unit ? unit.tenantName : user.name, unitId: unit?.id,
    }));
    toast('התקלה דווחה בהצלחה');
    onClose();
  }

  return (
    <Modal title="דיווח על תקלה חדשה" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <p className="rounded-xl bg-indigo-50 px-3 py-2 text-xs text-indigo-700">מנהל הוועד יקבל התראה, יקבע את רמת הדחיפות וישייך את התקלה לאיש אחזקה.</p>
        <Field label="כותרת התקלה *"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="למשל: נזילה בחדר המדרגות" autoFocus /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="קטגוריה">
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
              {Object.entries(categoryLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="מיקום בבניין *"><input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="למשל: לובי, קומה 3, חניון" /></Field>
        </div>
        <Field label="תיאור"><textarea className="input min-h-24 resize-y" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="פרטים נוספים שיעזרו לטכנאי…" /></Field>
        <Field label="תמונה (אופציונלי)">
          {image ? (
            <div className="relative overflow-hidden rounded-xl border border-slate-200">
              <img src={image} alt="תצוגה מקדימה" className="max-h-56 w-full object-cover" />
              <button type="button" onClick={() => setImage(undefined)} className="absolute left-2 top-2 flex items-center gap-1 rounded-lg bg-white/90 px-2.5 py-1.5 text-xs font-medium text-red-600 shadow hover:bg-white"><Trash2 size={14} />הסר</button>
            </div>
          ) : camera ? (
            <CameraCapture
              onCapture={(d) => { setImage(d); setCamera(false); }}
              onCancel={() => setCamera(false)}
              onUnavailable={(r) => { setCamera(false); toast(`${r} – אפשר להעלות תמונה מהגלריה`, 'error'); }} />
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setCamera(true)}
                className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50/40">
                <Camera size={24} className="text-indigo-400" />צילום במצלמה
              </button>
              <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50/40">
                <ImagePlus size={24} className="text-indigo-400" />העלאה מהגלריה
                <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
              </label>
            </div>
          )}
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>ביטול</Button>
          <Button type="submit" icon={Send} disabled={busy}>שליחת דיווח</Button>
        </div>
      </form>
    </Modal>
  );
}
