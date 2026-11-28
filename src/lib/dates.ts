export const CURRENT_MONTH = new Date().toISOString().slice(0, 7);

export function monthKey(offset: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - offset);
  return d.toISOString().slice(0, 7);
}
