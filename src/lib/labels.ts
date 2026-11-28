import type { IssueCategory, IssueStatus, PaymentStatus, Urgency } from '../types';

export const categoryLabel: Record<IssueCategory, string> = {
  elevator: 'מעלית', plumbing: 'אינסטלציה', electric: 'חשמל', cleaning: 'ניקיון', gardening: 'גינון',
};
export const urgencyLabel: Record<Urgency, string> = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' };
export const statusLabel: Record<IssueStatus, string> = {
  open: 'פתוח', assigned: 'שויך לאחזקה', in_progress: 'בטיפול', done: 'הושלם',
};
export const paymentLabel: Record<PaymentStatus, string> = { paid: 'שולם', late: 'באיחור', pending: 'ממתין' };
export const expenseCategories = ['חשמל', 'ניקיון', 'מעלית', 'תיקונים', 'גינון', 'ביטוח'];

export const fmtMoney = (n: number) => `₪${Math.round(n).toLocaleString('he-IL')}`;
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtMonth = (ym: string) => new Date(`${ym}-01`).toLocaleDateString('he-IL', { month: 'long' });
export const fmtMonthShort = (ym: string) => new Date(`${ym}-01`).toLocaleDateString('he-IL', { month: 'short' });
export function timeAgo(iso: string): string {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d <= 0) return 'היום';
  if (d === 1) return 'אתמול';
  return `לפני ${d} ימים`;
}
