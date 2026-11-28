# SmartVaad – מסד נתונים (PostgreSQL / Supabase)

## מודל
`organizations` (חברת ניהול **או** ועד בית) → `buildings` → `units`.
הרשאות נקבעות ב-`memberships` (משתמש + ארגון/בניין + תפקיד): `org_admin`, `building_manager`, `maintenance`, `tenant`.
ועד בית הוא ארגון עם בניין אחד – אותו קוד משרת את שני סוגי הלקוחות.

## סדר הרצה (pgAdmin → Query Tool, קובץ אחד בכל פעם)
1. `01_schema.sql` – טבלאות וטיפוסים
2. `02_functions.sql` – טריגרים ופונקציות RPC (כללי עסק)
3. `03_rls.sql` – Row Level Security והרשאות
4. `04_seed.sql` – **נתוני דמו בלבד** (לא להריץ בפרודקשן)
5. `05_storage.sql` – תיקיית תמונות (Supabase בלבד)

## חיבור pgAdmin ל-Supabase
Supabase → Project Settings → Database → Connection string. בחשבון החינמי החיבור הישיר הוא IPv6 בלבד,
לכן ב-Windows רגיל השתמשו ב-**Session pooler**:
Host = כתובת ה-pooler, Port = 5432, Maintenance DB = `postgres`, Username = `postgres.<project-ref>`,
SSL mode = `require`.

## משתמשי דמו (סיסמה לכולם: 1234 – להסיר לפני עלייה לאוויר)
- ועד בית: `admin@vaadflow.co.il`, `tenant@vaadflow.co.il`, `tech@vaadflow.co.il`
- חברת ניהול: `manager@ofek-demo.co.il`, `building@ofek-demo.co.il`, `noam@ofek-demo.co.il`, `shira@ofek-demo.co.il`

## בדיקות
`tests/rls.test.mjs` מריץ את כל הקבצים על Postgres אמיתי בזיכרון (PGlite) עם הדמיה של סכמת `auth`,
ובודק הרשאות וזרימות (61 בדיקות). הרצה:
`npm i -D @electric-sql/pglite && node db/tests/rls.test.mjs ./db`

## הערות אבטחה
- ללקוח אין INSERT/UPDATE ישיר על תקלות, תשלומים והצבעות – רק דרך הפונקציות.
- יצירת משתמשים (auth + membership) תיעשה ב-Edge Function עם service role – לעולם לא מהדפדפן.
- מפתח `service_role` אסור שיגיע לקוד הלקוח.
