import { monthKey } from './dates';
import type { Snapshot } from './snapshot';
import type { Account, AccountKind, FinanceMonth } from './types';

export const ACCOUNT_KINDS: { id: AccountKind; label: string; liability: boolean }[] = [
  { id: 'cash', label: 'Current / cash', liability: false },
  { id: 'savings', label: 'Savings', liability: false },
  { id: 'investment', label: 'Investments', liability: false },
  { id: 'pension', label: 'Pension', liability: false },
  { id: 'property', label: 'Property equity', liability: false },
  { id: 'debt', label: 'Debt (owed)', liability: true },
  { id: 'other', label: 'Other asset', liability: false },
];
export const isLiability = (k: AccountKind) => k === 'debt';

export const gbp = (v: number | null | undefined, opts: { sign?: boolean } = {}) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 2 });
  return v < 0 ? `−${s}` : opts.sign && v > 0 ? `+${s}` : s;
};

export function prevMonth(key: string) {
  const [y, m] = key.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}
export function monthLabel(key: string, long = false) {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-GB', { month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' });
}
export function monthEnd(key: string) {
  const [y, m] = key.split('-').map(Number);
  return `${key}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

export interface MonthSummary {
  key: string;
  month: FinanceMonth;
  income: number;
  spending: number;
  /** income − spending */
  surplus: number;
  /** surplus ÷ income; null without income. */
  savingsRate: number | null;
  assets: number;
  liabilities: number;
  netWorth: number | null;
  /** Change in net worth since the previous check-in that recorded balances. */
  netWorthChange: number | null;
  /** Accounts that had a balance recorded this month. */
  balanceCount: number;
}

/**
 * Net worth only counts accounts with a balance recorded in that check-in, so a missing balance never
 * silently becomes zero.
 */
export function summarise(s: Snapshot, m: FinanceMonth, previous?: FinanceMonth): MonthSummary {
  let assets = 0;
  let liabilities = 0;
  let n = 0;
  for (const a of s.accounts) {
    const v = m.balances[a.id];
    if (v === undefined || v === null || !Number.isFinite(v)) continue;
    n++;
    if (isLiability(a.kind)) liabilities += Math.abs(v);
    else assets += v;
  }
  const netWorth = n ? assets - liabilities : null;
  let netWorthChange: number | null = null;
  if (previous && netWorth !== null) {
    const p = summarise(s, previous);
    if (p.netWorth !== null) netWorthChange = netWorth - p.netWorth;
  }
  const surplus = m.income - m.spending;
  return { key: m.id, month: m, income: m.income, spending: m.spending, surplus, savingsRate: m.income > 0 ? surplus / m.income : null, assets, liabilities, netWorth, netWorthChange, balanceCount: n };
}

/** All check-ins, oldest first, each compared with the one before it. */
export function monthSummaries(s: Snapshot): MonthSummary[] {
  return s.financeMonths.map((m, i) => summarise(s, m, s.financeMonths[i - 1]));
}

export function monthSummary(s: Snapshot, key: string): MonthSummary | null {
  const i = s.financeMonths.findIndex((m) => m.id === key);
  return i < 0 ? null : summarise(s, s.financeMonths[i], s.financeMonths[i - 1]);
}

export interface BudgetLine {
  id: string;
  name: string;
  limit: number | null;
  spent: number | null;
  /** spent ÷ limit */
  used: number | null;
  over: boolean;
}

export function budgetLines(s: Snapshot, m: FinanceMonth | undefined): BudgetLine[] {
  return s.budgets
    .filter((b) => !b.archived)
    .map((b) => {
      const spent = m && m.byCategory[b.id] !== undefined ? m.byCategory[b.id] : null;
      const used = spent !== null && b.limit ? spent / b.limit : null;
      return { id: b.id, name: b.name, limit: b.limit, spent, used, over: used !== null && used > 1 };
    });
}

/** Sum of the category breakdown (null when no categories were filled in). */
export function categoryTotal(m: Partial<FinanceMonth> & { byCategory: Record<string, number> }): number | null {
  const vals = Object.values(m.byCategory).filter((v) => Number.isFinite(v));
  return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
}

/** Which month is due for a check-in: last month if it hasn't been recorded yet, otherwise none. */
export function dueMonth(s: Snapshot): string | null {
  if (!s.accounts.length && !s.financeMonths.length) return null;
  const last = prevMonth(monthKey(s.today));
  // Months before you started using Life OS are never "due".
  if (last < monthKey(s.profile.startDate)) return null;
  return s.financeMonths.some((m) => m.id === last) ? null : last;
}

export function accountBalanceSeries(s: Snapshot, a: Account) {
  return s.financeMonths.filter((m) => m.balances[a.id] !== undefined).map((m) => ({ key: m.id, value: m.balances[a.id] }));
}
