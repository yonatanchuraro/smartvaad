import type { DB } from '../types';
import { CURRENT_MONTH, monthKey } from './dates';

export const workersOf = (db: DB) => db.accounts.filter((a) => a.role === 'maintenance' && a.active);

export function currentPayments(db: DB) {
  return db.payments.filter((p) => p.month === CURRENT_MONTH);
}

export function collectionStats(db: DB) {
  const c = db.collection;
  return {
    total: c.total, paid: c.paid, pct: c.total ? Math.round((c.paid / c.total) * 100) : 0,
    late: c.lateUnits, pending: c.pendingUnits, paidCount: c.paidUnits,
  };
}

export function balance(db: DB) {
  return db.transactions.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
}

export function monthlySeries(db: DB, months = 6) {
  return Array.from({ length: months }, (_, i) => monthKey(months - 1 - i)).map((m) => {
    const tx = db.transactions.filter((t) => t.date.startsWith(m));
    return {
      month: m,
      income: tx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      expense: tx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    };
  });
}

export function expenseByCategory(db: DB) {
  const map = new Map<string, number>();
  db.transactions.filter((t) => t.type === 'expense').forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + t.amount));
  return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

export function pollResults(db: DB, pollId: string) {
  const poll = db.polls.find((p) => p.id === pollId)!;
  const total = Object.values(poll.results).reduce((s, n) => s + n, 0);
  return {
    total,
    participation: db.units.length ? Math.round((total / db.units.length) * 100) : 0,
    options: poll.options.map((o) => {
      const count = poll.results[o.id] ?? 0;
      return { ...o, count, pct: total ? Math.round((count / total) * 100) : 0 };
    }),
  };
}
