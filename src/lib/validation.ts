/** Email + password validation shared by the UI and the service layer. */

const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const DOMAIN_LABEL = /^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/** Returns an error message, or null when the address is valid (RFC 5321/5322 practical subset). */
export function validateEmail(raw: string): string | null {
  const email = raw.trim();
  if (!email) return 'נא להזין כתובת אימייל';
  if (email.length > 254) return 'כתובת האימייל ארוכה מדי';
  const parts = email.split('@');
  if (parts.length !== 2) return 'כתובת אימייל חייבת להכיל @ אחד';
  const [local, domain] = parts;
  if (!local || local.length > 64 || !LOCAL.test(local)) return 'החלק שלפני ה-@ אינו תקין';
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => DOMAIN_LABEL.test(l))) return 'שם הדומיין אינו תקין (למשל name@example.com)';
  if (!/^[A-Za-z]{2,}$/.test(labels[labels.length - 1])) return 'סיומת הדומיין אינה תקינה';
  return null;
}

const COMMON = new Set([
  'password', 'password1', 'password123', 'passw0rd', '12345678', '123456789', '1234567890', 'qwerty123', 'qwertyuiop',
  'iloveyou', 'admin123', 'welcome1', 'letmein1', 'abc12345', '11111111', 'vaadflow1', 'changeme',
]);

export interface PasswordRule { id: string; label: string; ok: boolean }

/** Policy: 8–64 chars, upper + lower + digit + symbol, not common, not derived from email/name. */
export function passwordRules(pw: string, ctx: { email?: string; name?: string } = {}): PasswordRule[] {
  const lower = pw.toLowerCase();
  const local = (ctx.email ?? '').split('@')[0].toLowerCase();
  const derived = (local.length >= 3 && lower.includes(local)) || (ctx.name ?? '').trim().toLowerCase().split(/\s+/).some((p) => p.length >= 3 && lower.includes(p));
  return [
    { id: 'len', label: 'לפחות 8 תווים (עד 64)', ok: pw.length >= 8 && pw.length <= 64 },
    { id: 'upper', label: 'אות גדולה באנגלית (A-Z)', ok: /[A-Z]/.test(pw) },
    { id: 'lower', label: 'אות קטנה באנגלית (a-z)', ok: /[a-z]/.test(pw) },
    { id: 'digit', label: 'ספרה אחת לפחות', ok: /\d/.test(pw) },
    { id: 'symbol', label: 'תו מיוחד אחד לפחות (!@#$…)', ok: /[^A-Za-z0-9\s]/.test(pw) },
    { id: 'common', label: 'לא סיסמה נפוצה, ולא מבוססת על האימייל או השם', ok: pw.length > 0 && !COMMON.has(lower) && !derived && !/^(.)\1+$/.test(pw) },
  ];
}

export function validatePassword(pw: string, ctx?: { email?: string; name?: string }): string | null {
  const failed = passwordRules(pw, ctx).find((r) => !r.ok);
  return failed ? `הסיסמה לא עומדת בדרישה: ${failed.label}` : null;
}
