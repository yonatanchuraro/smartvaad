/** Quick-login shortcuts for the demo data in db/04_seed.sql (remove before production). */
export const demoAccounts: { email: string; password: string; label: string; hint: string }[] = [
  { email: 'admin@vaadflow.co.il', password: '1234', label: 'מנהל – ועד בית הרצל 14', hint: 'ועד בית' },
  { email: 'tenant@vaadflow.co.il', password: '1234', label: 'דייר – דירה 12', hint: 'ועד בית' },
  { email: 'tech@vaadflow.co.il', password: '1234', label: 'איש אחזקה', hint: 'ועד בית' },
  { email: 'manager@ofek-demo.co.il', password: '1234', label: 'מנהלת חברת ניהול', hint: 'חברת ניהול' },
  { email: 'building@ofek-demo.co.il', password: '1234', label: 'מנהל בניין', hint: 'חברת ניהול' },
];
