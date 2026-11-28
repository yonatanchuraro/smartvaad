# Edge Function: admin-users

יצירה ועריכה של משתמשים דורשת הרשאות שרת (service role), ולכן נעשית בפונקציה ולא מהדפדפן.

## פריסה בלי התקנות (מהדפדפן)
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. שם הפונקציה בדיוק: `admin-users`.
3. הדבק את התוכן של `functions/admin-users/index.ts` ולחץ **Deploy**.
4. השאר את **Verify JWT** פעיל.

מפתחות `SUPABASE_URL`, `SUPABASE_ANON_KEY` ו-`SUPABASE_SERVICE_ROLE_KEY` מוזרקים אוטומטית – אין צורך להעתיק אותם לשום מקום.
