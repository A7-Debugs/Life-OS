import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, CalendarCheck, Pencil, Plus, Settings2, Trash2, Wallet } from 'lucide-react';
import { useStore } from '@/lib/store';
import * as A from '@/lib/actions';
import { monthKey } from '@/lib/dates';
import { DEFAULT_ACCOUNTS, DEFAULT_BUDGETS } from '@/lib/defaults';
import { ACCOUNT_KINDS, budgetLines, categoryTotal, dueMonth, gbp, isLiability, monthLabel, monthSummaries, monthSummary, prevMonth } from '@/lib/finance';
import type { Account, AccountKind, BudgetCategory } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Page, PageHeader } from '@/components/layout';
import { Card, Panel } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Confirm, Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Chips';
import { Input, NumberField, Textarea } from '@/components/ui/Input';
import { NONE, Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { EmptyState, pct, Progress, StatCard } from '@/components/Visuals';
import { Bars, ChartCard, Lines, ShareList } from '@/components/charts';
import { CATEGORY_COLORS } from '@/lib/defaults';
import { useToast } from '@/components/ui/Toaster';
import { liveGoals } from '@/lib/goals';

export default function Finance() {
  const { s } = useStore();
  const [checkIn, setCheckIn] = useState<string | null>(null);
  const [manage, setManage] = useState(false);
  const setUp = s.accounts.length > 0 || s.budgets.length > 0;
  const months = s.financeMonths.map((m) => m.id);
  const latest = months.at(-1) ?? null;
  const [key, setKey] = useState<string | null>(latest);
  useEffect(() => {
    if (key === null || !months.includes(key)) setKey(latest);
  }, [latest, key, months]);
  const due = dueMonth(s);

  return (
    <>
      <PageHeader
        title="Finances"
        subtitle="A simple monthly check-in: income, spending, balances and budgets"
        actions={
          setUp && (
            <>
              <Button size="icon-sm" variant="ghost" aria-label="Accounts and budgets" onClick={() => setManage(true)}>
                <Settings2 size={16} />
              </Button>
              <Button size="sm" onClick={() => setCheckIn(due ?? monthKey(s.today))}>
                <CalendarCheck size={15} /> Check in
              </Button>
            </>
          )
        }
      />
      <Page>
        {!setUp ? (
          <Setup />
        ) : (
          <>
            {due && (
              <Card className="p-3.5 mb-4 flex items-center justify-between gap-3 border-accent/40">
                <p className="text-[13px]">
                  <span className="font-medium">{monthLabel(due, true)} check-in is due.</span> <span className="text-fg-3">Takes about two minutes.</span>
                </p>
                <Button size="sm" onClick={() => setCheckIn(due)}>
                  Check in
                </Button>
              </Card>
            )}
            {months.length === 0 ? (
              <Card>
                <EmptyState icon={<Wallet size={18} />} title="No check-ins yet" body="Record this month's income, spending and balances. Each month builds your net worth and savings history." action={<Button size="sm" onClick={() => setCheckIn(monthKey(s.today))}>Do your first check-in</Button>} />
              </Card>
            ) : (
              <Overview monthKey={key ?? latest!} months={months} onMonth={setKey} onEdit={(k) => setCheckIn(k)} />
            )}
          </>
        )}
      </Page>
      {checkIn && <CheckIn monthKey={checkIn} onClose={() => setCheckIn(null)} onSaved={(k) => setKey(k)} />}
      <Manage open={manage} onOpenChange={setManage} />
    </>
  );
}

function Setup() {
  const toast = useToast();
  const [accounts, setAccounts] = useState(DEFAULT_ACCOUNTS.map((a) => ({ ...a, on: a.kind !== 'pension' && a.kind !== 'debt' ? true : false })));
  const [budgets, setBudgets] = useState(DEFAULT_BUDGETS.map((name) => ({ name, on: true, limit: '' })));
  return (
    <div className="max-w-2xl">
      <h2 className="text-lg font-semibold">Set up your monthly check-in</h2>
      <p className="text-[13px] text-fg-2 mt-1">Once a month you'll enter your income, what you spent, and your account balances. No bank connection; everything stays on this device. You can change all of this later.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
        <Panel title="Accounts to track" subtitle="Balances give you net worth">
          <ul className="space-y-1.5">
            {accounts.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <Switch checked={a.on} onCheckedChange={(on) => setAccounts(accounts.map((x, j) => (j === i ? { ...x, on } : x)))} ariaLabel={`Track ${a.name}`} />
                <Input className="h-8 flex-1" value={a.name} onChange={(e) => setAccounts(accounts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Account name" />
                <span className="text-[11px] text-fg-3 w-20 truncate">{ACCOUNT_KINDS.find((k) => k.id === a.kind)?.label}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Spending categories" subtitle="Optional monthly limits (£)">
          <ul className="space-y-1.5">
            {budgets.map((b, i) => (
              <li key={i} className="flex items-center gap-2">
                <Switch checked={b.on} onCheckedChange={(on) => setBudgets(budgets.map((x, j) => (j === i ? { ...x, on } : x)))} ariaLabel={`Track ${b.name}`} />
                <Input className="h-8 flex-1" value={b.name} onChange={(e) => setBudgets(budgets.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} aria-label="Category name" />
                <NumberField className="h-8 w-24" placeholder="No limit" value={b.limit} onChange={(e) => setBudgets(budgets.map((x, j) => (j === i ? { ...x, limit: e.target.value } : x)))} aria-label={`${b.name} limit`} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Button
        className="mt-4"
        onClick={() =>
          A.setupFinance({ accounts: accounts.filter((a) => a.on), budgets: budgets.filter((b) => b.on).map((b) => ({ name: b.name, limit: b.limit ? Number(b.limit) : null })) })
            .then(() => toast('Finances set up'))
            .catch((e) => toast(e.message, 'error'))
        }
      >
        Start tracking
      </Button>
    </div>
  );
}

function Overview({ monthKey: key, months, onMonth, onEdit }: { monthKey: string; months: string[]; onMonth: (k: string) => void; onEdit: (k: string) => void }) {
  const { s } = useStore();
  const sum = monthSummary(s, key)!;
  const all = monthSummaries(s);
  const lines = budgetLines(s, sum.month);
  const target = s.settings.finance.targetSavingsRate;
  const series = all.slice(-12).map((m) => ({ label: monthLabel(m.key).replace(' 20', " '"), netWorth: m.netWorth === null ? null : Math.round(m.netWorth), income: Math.round(m.income), spending: Math.round(m.spending), rate: m.savingsRate === null ? null : Math.round(m.savingsRate * 100) }));
  const byCat = lines.filter((l) => l.spent).map((l, i) => ({ id: l.id, name: l.name, color: CATEGORY_COLORS[i % CATEGORY_COLORS.length], value: l.spent! }));
  const uncategorised = sum.spending - (categoryTotal(sum.month) ?? 0);
  if (byCat.length && uncategorised > 0.5) byCat.push({ id: 'other', name: 'Not categorised', color: 'var(--fg-3)', value: uncategorised });
  const prev = all.find((m) => m.key === prevMonth(key));
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-48">
          <Select ariaLabel="Month" value={key} onValueChange={onMonth} options={[...months].reverse().map((k) => ({ value: k, label: monthLabel(k, true) }))} />
        </div>
        <Button size="sm" variant="ghost" onClick={() => onEdit(key)}>
          <Pencil size={14} /> Edit
        </Button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <StatCard label="Net worth" value={gbp(sum.netWorth)} sub={sum.netWorthChange === null ? `${sum.balanceCount} account${sum.balanceCount === 1 ? '' : 's'}` : <Change v={sum.netWorthChange} />} />
        <StatCard label="Income" value={gbp(sum.income)} sub={prev ? <Change v={sum.income - prev.income} /> : 'this month'} />
        <StatCard label="Spending" value={gbp(sum.spending)} sub={prev ? <Change v={sum.spending - prev.spending} invert /> : 'this month'} />
        <StatCard label="Saved" value={gbp(sum.surplus)} sub="income − spending" tone={sum.surplus < 0 ? 'danger' : undefined} />
        <StatCard label="Savings rate" value={pct(sum.savingsRate)} sub={`target ${Math.round(target * 100)}%`} tone={sum.savingsRate === null ? undefined : sum.savingsRate >= target ? 'success' : sum.savingsRate < 0 ? 'danger' : 'warning'} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ChartCard title="Net worth" subtitle="From your monthly balances" empty={series.filter((x) => x.netWorth !== null).length >= 2 ? null : 'Appears after two check-ins with balances.'}>
          <Lines data={series} series={[{ key: 'netWorth', name: 'Net worth', color: 'var(--accent)' }]} unit="" yMin={Math.min(0, ...series.map((x) => x.netWorth ?? 0))} />
        </ChartCard>
        <ChartCard title="Income vs spending" subtitle="By month" empty={series.length >= 1 ? null : 'No data yet.'}>
          <Bars data={series} series={[{ key: 'income', name: 'Income', color: CATEGORY_COLORS[0] }, { key: 'spending', name: 'Spending', color: CATEGORY_COLORS[1] }]} />
        </ChartCard>
        <ChartCard title="Savings rate" subtitle={`Share of income kept · target ${Math.round(target * 100)}%`} empty={series.filter((x) => x.rate !== null).length >= 2 ? null : 'Appears after two check-ins with income.'}>
          <Lines data={series} series={[{ key: 'rate', name: 'Savings rate', color: 'var(--success)' }]} unit="%" yMin={Math.min(0, ...series.map((x) => x.rate ?? 0))} />
        </ChartCard>
        <ChartCard title="Where the money went" subtitle={monthLabel(key, true)} empty={byCat.length ? null : 'Fill in categories in the check-in to see this.'}>
          <ShareList rows={byCat} format={(v) => gbp(v)} />
        </ChartCard>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Panel title="Budgets" subtitle={monthLabel(key, true)}>
          {lines.length === 0 ? (
            <p className="text-[13px] text-fg-3">No spending categories. Add them under the settings icon.</p>
          ) : (
            <ul className="space-y-3">
              {lines.map((l) => (
                <li key={l.id}>
                  <div className="flex justify-between gap-2 text-[13px]">
                    <span className="truncate">{l.name}</span>
                    <span className={cn('tnum', l.over ? 'text-danger font-medium' : 'text-fg-2')}>
                      {l.spent === null ? '—' : gbp(l.spent)}
                      {l.limit ? <span className="text-fg-3"> / {gbp(l.limit)}</span> : null}
                    </span>
                  </div>
                  {l.limit ? <Progress className="mt-1" height={4} value={l.used} color={l.over ? 'var(--danger)' : l.used !== null && l.used > 0.9 ? 'var(--warning)' : 'var(--success)'} /> : null}
                  {l.over && <p className="text-[11px] text-danger mt-0.5">Over by {gbp(l.spent! - l.limit!)}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Accounts" subtitle="Balances at this check-in">
          <ul className="divide-y divide-line text-[13px]">
            {s.accounts
              .filter((a) => !a.archived || sum.month.balances[a.id] !== undefined)
              .map((a) => {
                const v = sum.month.balances[a.id];
                const pv = prev?.month.balances[a.id];
                const goal = a.goalId ? s.goalById.get(a.goalId) : undefined;
                return (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block truncate">{a.name}</span>
                      <span className="block text-[11px] text-fg-3 truncate">
                        {ACCOUNT_KINDS.find((k) => k.id === a.kind)?.label}
                        {goal && (
                          <>
                            {' · feeds '}
                            <Link to={`/goals/${goal.id}`} className="underline">
                              {goal.title}
                            </Link>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className={cn('block tnum font-medium', isLiability(a.kind) && 'text-danger')}>{v === undefined ? '—' : isLiability(a.kind) ? `−${gbp(Math.abs(v))}` : gbp(v)}</span>
                      {v !== undefined && pv !== undefined && v !== pv && <span className="block text-[11px] text-fg-3 tnum">{gbp(v - pv, { sign: true })}</span>}
                    </span>
                  </li>
                );
              })}
          </ul>
          {sum.month.note && <p className="mt-3 text-xs text-fg-3 whitespace-pre-line">Note: {sum.month.note}</p>}
        </Panel>
      </div>
    </div>
  );
}

function Change({ v, invert }: { v: number; invert?: boolean }) {
  if (Math.abs(v) < 0.5) return <span className="text-fg-3">no change</span>;
  const good = invert ? v < 0 : v > 0;
  return (
    <span className={cn('inline-flex items-center gap-0.5', good ? 'text-success' : 'text-danger')}>
      {v > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {gbp(v, { sign: true })}
    </span>
  );
}

function CheckIn({ monthKey: key, onClose, onSaved }: { monthKey: string; onClose: () => void; onSaved: (k: string) => void }) {
  const { s } = useStore();
  const toast = useToast();
  const [month, setMonth] = useState(key);
  const existing = s.financeMonths.find((m) => m.id === month);
  const previous = [...s.financeMonths].reverse().find((m) => m.id < month);
  const accounts = s.accounts.filter((a) => !a.archived);
  const budgets = s.budgets.filter((b) => !b.archived);
  const str = (v: number | undefined) => (v === undefined ? '' : String(v));
  const init = useMemo(
    () => ({
      income: str(existing?.income ?? previous?.income),
      spending: existing ? String(existing.spending) : '',
      cats: Object.fromEntries(budgets.map((b) => [b.id, str(existing?.byCategory[b.id])])),
      bals: Object.fromEntries(accounts.map((a) => [a.id, str(existing?.balances[a.id] ?? previous?.balances[a.id])])),
      note: existing?.note ?? '',
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [month],
  );
  const [f, setF] = useState(init);
  useEffect(() => setF(init), [init]);
  const catSum = Object.values(f.cats).filter((v) => v !== '').reduce((a, v) => a + Number(v), 0);
  const anyCat = Object.values(f.cats).some((v) => v !== '');
  const thisMonth = monthKey(s.today);
  const monthOptions = Array.from({ length: 13 }, (_, i) => {
    let k = thisMonth;
    for (let j = 0; j < i; j++) k = prevMonth(k);
    return k;
  });

  async function save() {
    try {
      const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
      await A.saveFinanceMonth(month, {
        income: f.income.trim() === '' ? NaN : Number(f.income),
        spending: f.spending.trim() === '' ? null : Number(f.spending),
        byCategory: Object.fromEntries(Object.entries(f.cats).map(([k, v]) => [k, num(v)])),
        balances: Object.fromEntries(Object.entries(f.bals).map(([k, v]) => [k, num(v)])),
        note: f.note,
      });
      toast(`${monthLabel(month, true)} saved`);
      onSaved(month);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Monthly check-in" description="Round numbers are fine. Balances are pre-filled from last month."
      footer={
        <>
          {existing && (
            <Button variant="ghost" className="mr-auto text-danger" onClick={() => A.deleteFinanceMonth(month).then(() => (toast(`${monthLabel(month, true)} deleted`), onClose()))}>
              <Trash2 size={15} /> Delete month
            </Button>
          )}
          <Button onClick={save}>Save check-in</Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Month">
          <Select value={month} onValueChange={setMonth} options={monthOptions.map((k) => ({ value: k, label: `${monthLabel(k, true)}${s.financeMonths.some((m) => m.id === k) ? ' ✓' : ''}` }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Income (£)" hint="Take-home, all sources">
            <NumberField min={0} value={f.income} onChange={(e) => setF({ ...f, income: e.target.value })} />
          </Field>
          <Field label="Total spending (£)" hint={anyCat ? `Leave blank to use categories: ${gbp(catSum)}` : 'Everything that went out, excluding savings transfers'}>
            <NumberField min={0} value={f.spending} placeholder={anyCat ? String(Math.round(catSum)) : ''} onChange={(e) => setF({ ...f, spending: e.target.value })} />
          </Field>
        </div>
        {budgets.length > 0 && (
          <div>
            <p className="text-[13px] font-medium text-fg-2 mb-1.5">Spending by category (optional)</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2">
              {budgets.map((b) => (
                <label key={b.id} className="block">
                  <span className="block text-xs text-fg-3 mb-0.5 truncate">
                    {b.name}
                    {b.limit ? ` · limit ${gbp(b.limit)}` : ''}
                  </span>
                  <NumberField className="h-9" min={0} value={f.cats[b.id] ?? ''} onChange={(e) => setF({ ...f, cats: { ...f.cats, [b.id]: e.target.value } })} />
                </label>
              ))}
            </div>
            {anyCat && f.spending.trim() !== '' && Math.abs(catSum - Number(f.spending)) > 1 && <p className="text-[11px] text-fg-3 mt-1">Categories add up to {gbp(catSum)}; the difference shows as “Not categorised”.</p>}
          </div>
        )}
        {accounts.length > 0 && (
          <div>
            <p className="text-[13px] font-medium text-fg-2 mb-1.5">Balances (£)</p>
            <div className="space-y-2">
              {accounts.map((a) => (
                <label key={a.id} className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 text-[13px] truncate">
                    {a.name}
                    {isLiability(a.kind) && <span className="text-fg-3 text-xs"> (amount owed)</span>}
                  </span>
                  <NumberField className="h-9 w-32" value={f.bals[a.id] ?? ''} onChange={(e) => setF({ ...f, bals: { ...f.bals, [a.id]: e.target.value } })} />
                </label>
              ))}
            </div>
            <p className="text-[11px] text-fg-3 mt-1">Leave a balance blank to skip it this month; it won't be counted as zero.</p>
          </div>
        )}
        <Field label="Notes">
          <Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Anything unusual this month?" />
        </Field>
      </div>
    </Dialog>
  );
}

function Manage({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { s } = useStore();
  const toast = useToast();
  const [delAcc, setDelAcc] = useState<Account | null>(null);
  const [delBud, setDelBud] = useState<BudgetCategory | null>(null);
  const [newAcc, setNewAcc] = useState({ name: '', kind: 'savings' as AccountKind });
  const [newBud, setNewBud] = useState({ name: '', limit: '' });
  const numericGoals = liveGoals(s).filter((g) => g.measurement === 'numeric' || g.measurement === 'hybrid');
  const run = (p: Promise<unknown>) => p.catch((e) => toast(e.message, 'error'));
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Accounts & budgets" className="sm:max-w-2xl">
      <div className="space-y-6">
        <section>
          <h3 className="text-[13px] font-semibold mb-2">Accounts</h3>
          <ul className="space-y-2">
            {s.accounts.map((a) => (
              <li key={a.id} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_130px_170px_auto] gap-2 items-center">
                <Input className="h-8" defaultValue={a.name} onBlur={(e) => e.target.value.trim() !== a.name && run(A.saveAccount({ ...a, name: e.target.value }))} aria-label="Account name" />
                <Button size="icon-sm" variant="ghost" className="sm:order-last text-fg-3" aria-label={`Delete ${a.name}`} onClick={() => setDelAcc(a)}>
                  <Trash2 size={14} />
                </Button>
                <Select className="h-8" ariaLabel="Type" value={a.kind} onValueChange={(kind) => run(A.saveAccount({ ...a, kind: kind as AccountKind }))} options={ACCOUNT_KINDS.map((k) => ({ value: k.id, label: k.label }))} />
                <Select className="h-8" ariaLabel="Feeds goal" value={a.goalId ?? NONE} onValueChange={(g) => run(A.saveAccount({ ...a, goalId: g === NONE ? null : g }))} options={[{ value: NONE, label: 'No linked goal' }, ...numericGoals.map((g) => ({ value: g.id, label: `Feeds: ${g.title}` }))]} />
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2 mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(A.saveAccount({ name: newAcc.name, kind: newAcc.kind, goalId: null }).then(() => setNewAcc({ ...newAcc, name: '' })));
            }}
          >
            <Input className="h-9" placeholder="New account" value={newAcc.name} onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })} />
            <Select className="h-9 w-36" ariaLabel="New account type" value={newAcc.kind} onValueChange={(k) => setNewAcc({ ...newAcc, kind: k as AccountKind })} options={ACCOUNT_KINDS.map((k) => ({ value: k.id, label: k.label }))} />
            <Button type="submit" size="sm" variant="secondary" className="h-9" disabled={!newAcc.name.trim()}>
              <Plus size={14} />
            </Button>
          </form>
          <p className="text-[11px] text-fg-3 mt-1.5">Link an account to a goal measured by a number (e.g. “Build £20,000 in savings”) and each check-in updates that goal automatically.</p>
        </section>
        <section>
          <h3 className="text-[13px] font-semibold mb-2">Spending categories & monthly limits</h3>
          <ul className="space-y-2">
            {s.budgets.map((b) => (
              <li key={b.id} className="flex gap-2 items-center">
                <Input className="h-8 flex-1" defaultValue={b.name} onBlur={(e) => e.target.value.trim() !== b.name && run(A.saveBudget({ ...b, name: e.target.value }))} aria-label="Category name" />
                <NumberField className="h-8 w-28" placeholder="No limit" defaultValue={b.limit ?? ''} onBlur={(e) => run(A.saveBudget({ ...b, limit: e.target.value ? Number(e.target.value) : null }))} aria-label={`${b.name} limit`} />
                <Button size="icon-sm" variant="ghost" className="text-fg-3" aria-label={`Delete ${b.name}`} onClick={() => setDelBud(b)}>
                  <Trash2 size={14} />
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="flex gap-2 mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(A.saveBudget({ name: newBud.name, limit: newBud.limit ? Number(newBud.limit) : null }).then(() => setNewBud({ name: '', limit: '' })));
            }}
          >
            <Input className="h-9" placeholder="New category" value={newBud.name} onChange={(e) => setNewBud({ ...newBud, name: e.target.value })} />
            <NumberField className="h-9 w-28" placeholder="Limit £" value={newBud.limit} onChange={(e) => setNewBud({ ...newBud, limit: e.target.value })} />
            <Button type="submit" size="sm" variant="secondary" className="h-9" disabled={!newBud.name.trim()}>
              <Plus size={14} />
            </Button>
          </form>
        </section>
        <section>
          <h3 className="text-[13px] font-semibold mb-2">Check-in settings</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Target savings rate (%)">
              <NumberField className="h-9" min={0} max={90} value={Math.round(s.settings.finance.targetSavingsRate * 100)} onChange={(e) => A.updateSettings({ finance: { ...s.settings.finance, targetSavingsRate: Math.max(0, Math.min(0.9, Number(e.target.value) / 100)) } })} />
            </Field>
            <Field label="Habit ticked by a check-in">
              <Select className="h-9" value={s.settings.finance.habitId ?? NONE} onValueChange={(v) => A.updateSettings({ finance: { ...s.settings.finance, habitId: v === NONE ? null : v } })} options={[{ value: NONE, label: 'None' }, ...s.habits.filter((h) => h.active).map((h) => ({ value: h.id, label: h.name }))]} />
            </Field>
          </div>
        </section>
      </div>
      <Confirm open={!!delAcc} onOpenChange={(o) => !o && setDelAcc(null)} title={`Delete ${delAcc?.name}?`} body="Its balance is removed from every past check-in, which changes your net worth history." onConfirm={() => delAcc && run(A.deleteAccount(delAcc.id))} />
      <Confirm open={!!delBud} onOpenChange={(o) => !o && setDelBud(null)} title={`Delete ${delBud?.name}?`} body="Its amounts are removed from past check-ins; your total spending stays the same." onConfirm={() => delBud && run(A.deleteBudget(delBud.id))} />
    </Dialog>
  );
}
