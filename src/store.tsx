import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/**
 * Hisab data store — offline-first, single source of truth.
 *
 * Everything the app shows (balances, weekly/monthly totals, budgets,
 * udhaar, bills, goals) is derived from these records; there are no
 * hard-coded display numbers. The seed reproduces the approved mockup
 * figures from real transactions relative to today:
 *   today spent ₹320 · this week ₹3,240 · last week ₹2,880
 *   month spent ₹23,550 · month income ₹25,423 · balance ₹18,450
 */

export type AccountType = 'Cash' | 'Bank' | 'UPI' | 'Card';
export type TxType = 'expense' | 'income' | 'transfer';
export type PaymentMode = 'UPI' | 'Cash' | 'Card' | 'Bank' | 'Other';
export type Language = 'en' | 'ml';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: number;
  color: string;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income' | 'both';
  /** Ionicons outline icon name, e.g. 'fast-food-outline'. */
  icon: string;
  color: string;
}

export interface Transaction {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string;
  accountId: string;
  /** Destination account, only for type 'transfer'. */
  toAccountId?: string;
  /** yyyy-mm-dd */
  date: string;
  note?: string;
  paymentMode: PaymentMode;
}

export interface Budget {
  id: string;
  /** null = overall monthly budget. */
  categoryId: string | null;
  amount: number;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  kind: 'bill' | 'income';
  categoryId: string;
  accountId: string;
  frequency: 'weekly' | 'monthly' | 'yearly';
  /** yyyy-mm-dd */
  nextDue: string;
  active: boolean;
  /** yyyy-mm-dd */
  lastPaid?: string;
}

export interface UdhaarPayment {
  id: string;
  amount: number;
  /** yyyy-mm-dd */
  date: string;
  note?: string;
}

export interface UdhaarEntry {
  id: string;
  name: string;
  phone?: string;
  /** Payee UPI ID for "Pay via UPI" (iOwe entries). */
  upiId?: string;
  direction: 'theyOwe' | 'iOwe';
  amount: number;
  /** yyyy-mm-dd */
  date: string;
  note?: string;
  payments: UdhaarPayment[];
  settled: boolean;
}

export interface PendingIncome {
  id: string;
  client: string;
  project: string;
  amount: number;
  /** yyyy-mm-dd */
  dueDate: string;
  received: boolean;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  /** yyyy-mm-dd */
  deadline?: string;
}

export interface Settings {
  name: string;
  language: Language;
  pin: string | null;
  reminders: boolean;
  premium: boolean;
  /** User's own UPI ID, used for "Request via UPI" links/QR. */
  ownUpiId?: string;
  /** Last account an entry was saved to; Add/Pay default to it silently. */
  lastAccountId?: string;
}

/** A payee the user has paid via UPI before, for one-tap refill. */
export interface RecentPayee {
  upiId: string;
  name?: string;
  /** yyyy-mm-dd of last payment */
  lastPaid: string;
  lastAmount?: number;
}

export interface HisabData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  bills: Bill[];
  udhaar: UdhaarEntry[];
  pendingIncome: PendingIncome[];
  goals: Goal[];
  settings: Settings;
  recentPayees: RecentPayee[];
}

/**
 * Account an entry defaults to when the user picks none:
 * last used, else the UPI account, else the first account.
 */
export function defaultAccountId(data: HisabData): string | null {
  return (
    data.accounts.find((a) => a.id === data.settings.lastAccountId)?.id ??
    data.accounts.find((a) => a.type === 'UPI')?.id ??
    data.accounts[0]?.id ??
    null
  );
}

/* ------------------------------------------------------------------ */
/* Date helpers                                                        */
/* ------------------------------------------------------------------ */

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Local-timezone yyyy-mm-dd (never UTC-shifted). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayISO(): string {
  return toISODate(new Date());
}

export function daysAgoISO(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

export function daysAheadISO(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Parses yyyy-mm-dd as a local date (midnight). */
export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** '2026-12-18' -> '18 Dec 2026' */
export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  return parseISO(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** '2026-12-18' (or a Date) -> '2026-12' */
export function monthKey(input: string | Date): string {
  return (typeof input === 'string' ? input : toISODate(input)).slice(0, 7);
}

export function currentMonthKey(): string {
  return monthKey(todayISO());
}

/** The due date one period after `iso`, clamping month/year ends. */
export function nextDueAfter(
  iso: string,
  frequency: Bill['frequency'],
): string {
  const d = parseISO(iso);
  if (frequency === 'weekly') {
    d.setDate(d.getDate() + 7);
    return toISODate(d);
  }
  const day = d.getDate();
  if (frequency === 'monthly') d.setMonth(d.getMonth() + 1, 1);
  else d.setFullYear(d.getFullYear() + 1, d.getMonth(), 1);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toISODate(d);
}

/* ------------------------------------------------------------------ */
/* Derived helpers                                                     */
/* ------------------------------------------------------------------ */

export function accountById(
  data: HisabData,
  id: string | null | undefined,
): Account | undefined {
  return data.accounts.find((a) => a.id === id);
}

export function categoryById(
  data: HisabData,
  id: string | null | undefined,
): Category | undefined {
  return data.categories.find((c) => c.id === id);
}

/** Opening balance + income - expenses +/- transfers for one account. */
export function accountBalance(data: HisabData, id: string): number {
  const account = accountById(data, id);
  let balance = account?.openingBalance ?? 0;
  for (const tx of data.transactions) {
    if (tx.type === 'income' && tx.accountId === id) balance += tx.amount;
    else if (tx.type === 'expense' && tx.accountId === id) balance -= tx.amount;
    else if (tx.type === 'transfer') {
      if (tx.accountId === id) balance -= tx.amount;
      if (tx.toAccountId === id) balance += tx.amount;
    }
  }
  return balance;
}

export function totalBalance(data: HisabData): number {
  return data.accounts.reduce(
    (sum, account) => sum + accountBalance(data, account.id),
    0,
  );
}

/** Transactions with from <= date <= to (yyyy-mm-dd, inclusive). */
export function txInRange(
  data: HisabData,
  from: string,
  to: string,
): Transaction[] {
  return data.transactions.filter((tx) => tx.date >= from && tx.date <= to);
}

export function sumType(txs: Transaction[], type: TxType): number {
  return txs
    .filter((tx) => tx.type === type)
    .reduce((sum, tx) => sum + tx.amount, 0);
}

/** Amount still outstanding on an udhaar entry (never negative). */
export function udhaarRemaining(entry: UdhaarEntry): number {
  const paid = entry.payments.reduce((sum, p) => sum + p.amount, 0);
  return Math.max(0, entry.amount - paid);
}

function paymentModeForAccount(
  data: HisabData,
  accountId: string,
): PaymentMode {
  const type = accountById(data, accountId)?.type;
  return type === 'Cash' || type === 'Bank' || type === 'UPI' || type === 'Card'
    ? type
    : 'Other';
}

/* ------------------------------------------------------------------ */
/* Seed data (approved mockup, from real transactions)                 */
/* ------------------------------------------------------------------ */

const PALETTE = ['#3760F9', '#17161B', '#D2FC59', '#DAD9FB', '#65D91F'];

export const presetCategories: Category[] = [
  { id: 'food', name: 'Food', kind: 'expense', icon: 'fast-food-outline', color: '#3760F9' },
  { id: 'groceries', name: 'Groceries', kind: 'expense', icon: 'basket-outline', color: '#65D91F' },
  { id: 'travel', name: 'Travel', kind: 'expense', icon: 'car-outline', color: '#17161B' },
  { id: 'shopping', name: 'Shopping', kind: 'expense', icon: 'bag-outline', color: '#DAD9FB' },
  { id: 'bills', name: 'Bills', kind: 'expense', icon: 'receipt-outline', color: '#3760F9' },
  { id: 'rent', name: 'Rent', kind: 'expense', icon: 'home-outline', color: '#17161B' },
  { id: 'work', name: 'Work', kind: 'both', icon: 'briefcase-outline', color: '#3760F9' },
  { id: 'health', name: 'Health', kind: 'expense', icon: 'medkit-outline', color: '#65D91F' },
  { id: 'entertainment', name: 'Entertainment', kind: 'expense', icon: 'film-outline', color: '#DAD9FB' },
  { id: 'education', name: 'Education', kind: 'expense', icon: 'school-outline', color: '#3760F9' },
  { id: 'salary', name: 'Salary', kind: 'income', icon: 'cash-outline', color: '#65D91F' },
  { id: 'business', name: 'Business', kind: 'income', icon: 'trending-up-outline', color: '#3760F9' },
  { id: 'interest', name: 'Interest', kind: 'income', icon: 'wallet-outline', color: '#DAD9FB' },
  { id: 'other', name: 'Other', kind: 'both', icon: 'ellipsis-horizontal-circle-outline', color: '#17161B' },
];

type SeedTx = [
  daysAgo: number,
  type: TxType,
  amount: number,
  categoryId: string,
  accountId: string,
  paymentMode: PaymentMode,
  note?: string,
];

const SEED_TXS: SeedTx[] = [
  // Today — ₹320 across 3 payments
  [0, 'expense', 180, 'food', 'upi', 'UPI', 'Food delivery'],
  [0, 'expense', 80, 'travel', 'cash', 'Cash', 'Auto'],
  [0, 'expense', 60, 'shopping', 'upi', 'UPI'],
  // Rest of this week (week total ₹3,240)
  [2, 'expense', 1240, 'groceries', 'upi', 'UPI'],
  [3, 'expense', 860, 'bills', 'bank', 'Bank', 'Electricity bill'],
  [4, 'expense', 420, 'food', 'card', 'Card'],
  [5, 'expense', 400, 'travel', 'upi', 'UPI', 'Fuel'],
  [1, 'income', 5113, 'business', 'bank', 'Bank', 'Client payment'],
  // Last week — ₹2,880
  [8, 'expense', 1100, 'groceries', 'upi', 'UPI'],
  [10, 'expense', 780, 'shopping', 'card', 'Card'],
  [12, 'expense', 600, 'food', 'upi', 'UPI'],
  [13, 'expense', 400, 'travel', 'cash', 'Cash'],
  [9, 'income', 4458, 'business', 'bank', 'Bank', 'Client payment'],
  // Earlier this month (month spent ₹23,550 · income ₹25,423)
  [15, 'expense', 5400, 'rent', 'bank', 'Bank', 'House rent'],
  [16, 'expense', 3900, 'groceries', 'bank', 'Bank'],
  [16, 'expense', 1820, 'travel', 'card', 'Card'],
  [16, 'income', 15852, 'salary', 'bank', 'Bank', 'Salary'],
  [17, 'expense', 2310, 'food', 'card', 'Card'],
  [17, 'expense', 2000, 'shopping', 'card', 'Card'],
  [17, 'expense', 1200, 'health', 'upi', 'UPI'],
  [17, 'expense', 800, 'entertainment', 'upi', 'UPI'],
];

export function seedData(): HisabData {
  return {
    accounts: [
      { id: 'cash', name: 'Cash', type: 'Cash', openingBalance: 2000, color: '#65D91F' },
      { id: 'bank', name: 'Bank', type: 'Bank', openingBalance: 10000, color: '#3760F9' },
      { id: 'upi', name: 'UPI', type: 'UPI', openingBalance: 3577, color: '#17161B' },
      { id: 'card', name: 'Card', type: 'Card', openingBalance: 1000, color: '#DAD9FB' },
    ],
    categories: presetCategories.map((c) => ({ ...c })),
    transactions: SEED_TXS.map(
      ([daysAgo, type, amount, categoryId, accountId, paymentMode, note], i) => ({
        id: `seed-tx-${i + 1}`,
        type,
        amount,
        categoryId,
        accountId,
        date: daysAgoISO(daysAgo),
        ...(note ? { note } : {}),
        paymentMode,
      }),
    ).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    budgets: [
      { id: 'budget-overall', categoryId: null, amount: 34600 },
      { id: 'budget-food', categoryId: 'food', amount: 4000 },
      { id: 'budget-groceries', categoryId: 'groceries', amount: 7000 },
      { id: 'budget-travel', categoryId: 'travel', amount: 3000 },
      { id: 'budget-shopping', categoryId: 'shopping', amount: 3500 },
      { id: 'budget-bills', categoryId: 'bills', amount: 6000 },
    ],
    bills: [
      {
        id: 'bill-rent',
        name: 'House rent',
        amount: 5400,
        kind: 'bill',
        categoryId: 'rent',
        accountId: 'bank',
        frequency: 'monthly',
        nextDue: daysAheadISO(5),
        active: true,
      },
      {
        id: 'bill-electricity',
        name: 'Electricity',
        amount: 860,
        kind: 'bill',
        categoryId: 'bills',
        accountId: 'bank',
        frequency: 'monthly',
        nextDue: daysAheadISO(2),
        active: true,
      },
      {
        id: 'bill-sip',
        name: 'SIP investment',
        amount: 5000,
        kind: 'bill',
        categoryId: 'other',
        accountId: 'bank',
        frequency: 'monthly',
        nextDue: daysAheadISO(7),
        active: true,
      },
      {
        id: 'bill-netflix',
        name: 'Netflix',
        amount: 649,
        kind: 'bill',
        categoryId: 'entertainment',
        accountId: 'card',
        frequency: 'monthly',
        nextDue: daysAheadISO(9),
        active: true,
      },
      {
        id: 'bill-salary',
        name: 'Salary',
        amount: 45000,
        kind: 'income',
        categoryId: 'salary',
        accountId: 'bank',
        frequency: 'monthly',
        nextDue: daysAheadISO(13),
        active: true,
      },
    ],
    udhaar: [
      {
        id: 'udhaar-ramesh',
        name: 'Ramesh',
        direction: 'theyOwe',
        amount: 2000,
        date: daysAgoISO(13),
        note: 'Since 5 December',
        payments: [],
        settled: false,
      },
      {
        id: 'udhaar-shop-credit',
        name: 'Shop credit',
        direction: 'theyOwe',
        amount: 4200,
        date: daysAgoISO(8),
        note: 'Since 10 December',
        payments: [],
        settled: false,
      },
      {
        id: 'udhaar-arun',
        name: 'Arun',
        direction: 'iOwe',
        amount: 2000,
        date: daysAgoISO(10),
        note: 'Partial ₹500 received',
        payments: [{ id: 'udhaar-arun-pay-1', amount: 500, date: daysAgoISO(4) }],
        settled: false,
      },
    ],
    pendingIncome: [
      {
        id: 'pending-aiie',
        client: 'AIIE',
        project: 'AIIE project',
        amount: 15000,
        dueDate: daysAheadISO(2),
        received: false,
      },
    ],
    goals: [
      { id: 'goal-emergency-fund', name: 'Emergency fund', target: 100000, saved: 32500 },
      { id: 'goal-new-laptop', name: 'New laptop', target: 80000, saved: 21000 },
    ],
    settings: {
      name: 'Muzammil',
      language: 'en',
      pin: null,
      reminders: true,
      premium: false,
    },
    recentPayees: [],
  };
}

/* ------------------------------------------------------------------ */
/* Validation / normalisation (storage load + import)                  */
/* ------------------------------------------------------------------ */

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);
const optStr = (v: unknown): string | undefined =>
  isStr(v) && v !== '' ? v : undefined;

const ACCOUNT_TYPES: AccountType[] = ['Cash', 'Bank', 'UPI', 'Card'];
const TX_TYPES: TxType[] = ['expense', 'income', 'transfer'];
const PAYMENT_MODES: PaymentMode[] = ['UPI', 'Cash', 'Card', 'Bank', 'Other'];

/**
 * Validates an unknown value as HisabData, filling safe defaults for
 * optional fields. Returns null if the shape is not recognisable, so a
 * corrupt backup can never wipe good data.
 */
function normalizeData(raw: unknown): HisabData | null {
  if (!isRecord(raw)) return null;
  const {
    accounts,
    categories,
    transactions,
    budgets,
    bills,
    udhaar,
    pendingIncome,
    goals,
    settings,
    recentPayees,
  } = raw;
  if (
    !Array.isArray(accounts) ||
    !Array.isArray(categories) ||
    !Array.isArray(transactions) ||
    !Array.isArray(budgets) ||
    !Array.isArray(bills) ||
    !Array.isArray(udhaar) ||
    !Array.isArray(pendingIncome) ||
    !Array.isArray(goals) ||
    !isRecord(settings) ||
    accounts.length === 0 ||
    categories.length === 0
  ) {
    return null;
  }

  const normAccounts: Account[] = [];
  for (const a of accounts) {
    if (!isRecord(a) || !isStr(a.id) || !isStr(a.name) || !isNum(a.openingBalance)) {
      return null;
    }
    normAccounts.push({
      id: a.id,
      name: a.name,
      type: ACCOUNT_TYPES.includes(a.type as AccountType)
        ? (a.type as AccountType)
        : 'Bank',
      openingBalance: a.openingBalance,
      color: optStr(a.color) ?? '#3760F9',
    });
  }

  const normCategories: Category[] = [];
  for (const c of categories) {
    if (!isRecord(c) || !isStr(c.id) || !isStr(c.name)) return null;
    normCategories.push({
      id: c.id,
      name: c.name,
      kind:
        c.kind === 'income' || c.kind === 'both' ? c.kind : 'expense',
      icon: optStr(c.icon) ?? 'pricetag-outline',
      color: optStr(c.color) ?? '#3760F9',
    });
  }

  const normTransactions: Transaction[] = [];
  for (const t of transactions) {
    if (
      !isRecord(t) ||
      !isStr(t.id) ||
      !TX_TYPES.includes(t.type as TxType) ||
      !isNum(t.amount) ||
      !isStr(t.categoryId) ||
      !isStr(t.accountId) ||
      !isStr(t.date)
    ) {
      return null;
    }
    const toAccountId = optStr(t.toAccountId);
    const note = optStr(t.note);
    normTransactions.push({
      id: t.id,
      type: t.type as TxType,
      amount: t.amount,
      categoryId: t.categoryId,
      accountId: t.accountId,
      ...(toAccountId ? { toAccountId } : {}),
      date: t.date,
      ...(note ? { note } : {}),
      paymentMode: PAYMENT_MODES.includes(t.paymentMode as PaymentMode)
        ? (t.paymentMode as PaymentMode)
        : 'Other',
    });
  }

  const normBudgets: Budget[] = [];
  for (const b of budgets) {
    if (
      !isRecord(b) ||
      !isStr(b.id) ||
      !(b.categoryId === null || isStr(b.categoryId)) ||
      !isNum(b.amount)
    ) {
      return null;
    }
    normBudgets.push({ id: b.id, categoryId: b.categoryId, amount: b.amount });
  }

  const normBills: Bill[] = [];
  for (const b of bills) {
    if (
      !isRecord(b) ||
      !isStr(b.id) ||
      !isStr(b.name) ||
      !isNum(b.amount) ||
      !isStr(b.categoryId) ||
      !isStr(b.accountId) ||
      !isStr(b.nextDue)
    ) {
      return null;
    }
    const lastPaid = optStr(b.lastPaid);
    normBills.push({
      id: b.id,
      name: b.name,
      amount: b.amount,
      kind: b.kind === 'income' ? 'income' : 'bill',
      categoryId: b.categoryId,
      accountId: b.accountId,
      frequency:
        b.frequency === 'weekly' || b.frequency === 'yearly'
          ? b.frequency
          : 'monthly',
      nextDue: b.nextDue,
      active: b.active !== false,
      ...(lastPaid ? { lastPaid } : {}),
    });
  }

  const normUdhaar: UdhaarEntry[] = [];
  for (const u of udhaar) {
    if (
      !isRecord(u) ||
      !isStr(u.id) ||
      !isStr(u.name) ||
      !isNum(u.amount) ||
      !isStr(u.date) ||
      !Array.isArray(u.payments)
    ) {
      return null;
    }
    const payments: UdhaarPayment[] = [];
    for (const p of u.payments) {
      if (!isRecord(p) || !isNum(p.amount) || !isStr(p.date)) return null;
      const note = optStr(p.note);
      payments.push({
        id: isStr(p.id) ? p.id : uid(),
        amount: p.amount,
        date: p.date,
        ...(note ? { note } : {}),
      });
    }
    const phone = optStr(u.phone);
    const upiId = optStr(u.upiId);
    const note = optStr(u.note);
    normUdhaar.push({
      id: u.id,
      name: u.name,
      ...(phone ? { phone } : {}),
      ...(upiId ? { upiId } : {}),
      direction: u.direction === 'iOwe' ? 'iOwe' : 'theyOwe',
      amount: u.amount,
      date: u.date,
      ...(note ? { note } : {}),
      payments,
      settled: u.settled === true,
    });
  }

  const normPending: PendingIncome[] = [];
  for (const p of pendingIncome) {
    if (
      !isRecord(p) ||
      !isStr(p.id) ||
      !isStr(p.client) ||
      !isNum(p.amount) ||
      !isStr(p.dueDate)
    ) {
      return null;
    }
    normPending.push({
      id: p.id,
      client: p.client,
      project: optStr(p.project) ?? '',
      amount: p.amount,
      dueDate: p.dueDate,
      received: p.received === true,
    });
  }

  const normGoals: Goal[] = [];
  for (const g of goals) {
    if (
      !isRecord(g) ||
      !isStr(g.id) ||
      !isStr(g.name) ||
      !isNum(g.target) ||
      !isNum(g.saved)
    ) {
      return null;
    }
    const deadline = optStr(g.deadline);
    normGoals.push({
      id: g.id,
      name: g.name,
      target: g.target,
      saved: g.saved,
      ...(deadline ? { deadline } : {}),
    });
  }

  return {
    accounts: normAccounts,
    categories: normCategories,
    transactions: normTransactions,
    budgets: normBudgets,
    bills: normBills,
    udhaar: normUdhaar,
    pendingIncome: normPending,
    goals: normGoals,
    settings: {
      name: optStr(settings.name) ?? 'Muzammil',
      language: settings.language === 'ml' ? 'ml' : 'en',
      pin: isStr(settings.pin) && settings.pin !== '' ? settings.pin : null,
      reminders: settings.reminders !== false,
      premium: settings.premium === true,
      ...(optStr(settings.ownUpiId)
        ? { ownUpiId: optStr(settings.ownUpiId) }
        : {}),
      ...(optStr(settings.lastAccountId)
        ? { lastAccountId: optStr(settings.lastAccountId) }
        : {}),
    },
    recentPayees: Array.isArray(recentPayees)
      ? recentPayees
          .filter(
            (r): r is Record<string, unknown> =>
              isRecord(r) && isStr(r.upiId) && r.upiId.includes('@'),
          )
          .map((r) => ({
            upiId: r.upiId as string,
            ...(optStr(r.name) ? { name: optStr(r.name) } : {}),
            lastPaid: isStr(r.lastPaid) ? r.lastPaid : todayISO(),
            ...(isNum(r.lastAmount) ? { lastAmount: r.lastAmount } : {}),
          }))
          .slice(0, 12)
      : [],
  };
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

export interface HisabStore {
  data: HisabData;
  loaded: boolean;
  saveAccount: (account: Account) => void;
  deleteAccount: (id: string) => void;
  saveTransaction: (transaction: Transaction) => void;
  deleteTransaction: (id: string) => void;
  addCategory: (name: string, kind: Category['kind']) => Category;
  setBudget: (categoryId: string | null, amount: number) => void;
  saveBill: (bill: Bill) => void;
  deleteBill: (id: string) => void;
  markBillPaid: (id: string) => void;
  saveUdhaar: (entry: UdhaarEntry) => void;
  deleteUdhaar: (id: string) => void;
  addUdhaarPayment: (id: string, amount: number, note?: string) => void;
  settleUdhaar: (id: string) => void;
  savePendingIncome: (item: PendingIncome) => void;
  deletePendingIncome: (id: string) => void;
  markPendingReceived: (id: string, accountId: string) => void;
  saveGoal: (goal: Goal) => void;
  deleteGoal: (id: string) => void;
  addToGoal: (id: string, amount: number) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  /** Record a confirmed UPI payment: expense tx + recent payee. */
  recordUpiPayment: (input: {
    upiId: string;
    payeeName?: string;
    amount: number;
    categoryId: string;
    accountId: string;
    note?: string;
  }) => void;
  /** Confirmed UPI payment towards an iOwe udhaar entry. */
  recordUdhaarUpiPayment: (
    id: string,
    amount: number,
    accountId: string,
    upiId?: string,
  ) => void;
  /** Confirmed UPI payment of a bill (marks paid + expense tx). */
  recordBillUpiPayment: (id: string, accountId: string) => void;
  importData: (json: string) => boolean;
  exportData: () => string;
  resetData: () => void;
}

const STORAGE_KEY = 'hisab.data.v2';

const HisabContext = createContext<HisabStore | null>(null);

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [item, ...list];
  const next = [...list];
  next[index] = item;
  return next;
}

export function HisabProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<HisabData>(() => seedData());
  const [loaded, setLoaded] = useState(false);
  // Only persist after a real mutation, so first launch keeps the seed's
  // relative dates fresh and a load can never overwrite stored data.
  const dirtyRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        try {
          const parsed = normalizeData(JSON.parse(raw));
          if (parsed) setData(parsed);
        } catch {
          // Corrupt storage: fall back to the seed rather than crash.
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (loaded && dirtyRef.current) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(
        () => undefined,
      );
    }
  }, [data, loaded]);

  const update = useCallback((fn: (prev: HisabData) => HisabData) => {
    dirtyRef.current = true;
    setData(fn);
  }, []);

  const saveAccount = useCallback(
    (account: Account) => {
      const item = { ...account, id: account.id || uid() };
      update((prev) => ({ ...prev, accounts: upsert(prev.accounts, item) }));
    },
    [update],
  );

  const deleteAccount = useCallback(
    (id: string) => {
      update((prev) =>
        prev.accounts.length <= 1
          ? prev
          : { ...prev, accounts: prev.accounts.filter((a) => a.id !== id) },
      );
    },
    [update],
  );

  const saveTransaction = useCallback(
    (transaction: Transaction) => {
      const item = { ...transaction, id: transaction.id || uid() };
      update((prev) => ({
        ...prev,
        transactions: upsert(prev.transactions, item),
        settings: { ...prev.settings, lastAccountId: item.accountId },
      }));
    },
    [update],
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
    },
    [update],
  );

  const addCategory = useCallback(
    (name: string, kind: Category['kind']): Category => {
      const trimmed = name.trim();
      const existing = dataRef.current.categories.find(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.kind === kind,
      );
      if (existing) return existing;
      const slug =
        trimmed
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'category';
      const taken = new Set(dataRef.current.categories.map((c) => c.id));
      let id = slug;
      let suffix = 2;
      while (taken.has(id)) {
        id = `${slug}-${suffix}`;
        suffix += 1;
      }
      const category: Category = {
        id,
        name: trimmed,
        kind,
        icon: 'pricetag-outline',
        color: PALETTE[dataRef.current.categories.length % PALETTE.length] ?? '#3760F9',
      };
      update((prev) =>
        prev.categories.some((c) => c.id === category.id)
          ? prev
          : { ...prev, categories: [...prev.categories, category] },
      );
      return category;
    },
    [update],
  );

  const setBudget = useCallback(
    (categoryId: string | null, amount: number) => {
      update((prev) => {
        if (amount <= 0) {
          return {
            ...prev,
            budgets: prev.budgets.filter((b) => b.categoryId !== categoryId),
          };
        }
        const existing = prev.budgets.find((b) => b.categoryId === categoryId);
        const budget: Budget = {
          id: existing?.id ?? uid(),
          categoryId,
          amount,
        };
        return { ...prev, budgets: upsert(prev.budgets, budget) };
      });
    },
    [update],
  );

  const saveBill = useCallback(
    (bill: Bill) => {
      const item = { ...bill, id: bill.id || uid() };
      update((prev) => ({ ...prev, bills: upsert(prev.bills, item) }));
    },
    [update],
  );

  const deleteBill = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        bills: prev.bills.filter((b) => b.id !== id),
      }));
    },
    [update],
  );

  const markBillPaid = useCallback(
    (id: string) => {
      update((prev) => {
        const bill = prev.bills.find((b) => b.id === id);
        if (!bill) return prev;
        const today = todayISO();
        const transaction: Transaction = {
          id: uid(),
          type: bill.kind === 'income' ? 'income' : 'expense',
          amount: bill.amount,
          categoryId: bill.categoryId,
          accountId: bill.accountId,
          date: today,
          note: bill.name,
          paymentMode: paymentModeForAccount(prev, bill.accountId),
        };
        // Advance one period, then keep advancing if it was long overdue
        // so the next due date always lands in the future.
        let nextDue = nextDueAfter(bill.nextDue, bill.frequency);
        while (nextDue <= today) {
          nextDue = nextDueAfter(nextDue, bill.frequency);
        }
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
          settings: { ...prev.settings, lastAccountId: bill.accountId },
          bills: prev.bills.map((b) =>
            b.id === id ? { ...b, nextDue, lastPaid: today } : b,
          ),
        };
      });
    },
    [update],
  );

  const saveUdhaar = useCallback(
    (entry: UdhaarEntry) => {
      const item = { ...entry, id: entry.id || uid() };
      update((prev) => ({ ...prev, udhaar: upsert(prev.udhaar, item) }));
    },
    [update],
  );

  const deleteUdhaar = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        udhaar: prev.udhaar.filter((u) => u.id !== id),
      }));
    },
    [update],
  );

  const addUdhaarPayment = useCallback(
    (id: string, amount: number, note?: string) => {
      if (amount <= 0) return;
      update((prev) => ({
        ...prev,
        udhaar: prev.udhaar.map((entry) => {
          if (entry.id !== id) return entry;
          const payments = [
            ...entry.payments,
            {
              id: uid(),
              amount,
              date: todayISO(),
              ...(note ? { note } : {}),
            },
          ];
          const next = { ...entry, payments };
          return { ...next, settled: udhaarRemaining(next) <= 0 };
        }),
      }));
    },
    [update],
  );

  const settleUdhaar = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        udhaar: prev.udhaar.map((entry) => {
          if (entry.id !== id || entry.settled) return entry;
          const remaining = udhaarRemaining(entry);
          const payments =
            remaining > 0
              ? [
                  ...entry.payments,
                  {
                    id: uid(),
                    amount: remaining,
                    date: todayISO(),
                    note: 'Settled',
                  },
                ]
              : entry.payments;
          return { ...entry, payments, settled: true };
        }),
      }));
    },
    [update],
  );

  const savePendingIncome = useCallback(
    (item: PendingIncome) => {
      const next = { ...item, id: item.id || uid() };
      update((prev) => ({
        ...prev,
        pendingIncome: upsert(prev.pendingIncome, next),
      }));
    },
    [update],
  );

  const deletePendingIncome = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        pendingIncome: prev.pendingIncome.filter((p) => p.id !== id),
      }));
    },
    [update],
  );

  const markPendingReceived = useCallback(
    (id: string, accountId: string) => {
      update((prev) => {
        const item = prev.pendingIncome.find((p) => p.id === id);
        if (!item || item.received) return prev;
        const transaction: Transaction = {
          id: uid(),
          type: 'income',
          amount: item.amount,
          categoryId: 'business',
          accountId,
          date: todayISO(),
          note: item.project
            ? `${item.client} · ${item.project}`
            : item.client,
          paymentMode: paymentModeForAccount(prev, accountId),
        };
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
          pendingIncome: prev.pendingIncome.map((p) =>
            p.id === id ? { ...p, received: true } : p,
          ),
        };
      });
    },
    [update],
  );

  const saveGoal = useCallback(
    (goal: Goal) => {
      const item = { ...goal, id: goal.id || uid() };
      update((prev) => ({ ...prev, goals: upsert(prev.goals, item) }));
    },
    [update],
  );

  const deleteGoal = useCallback(
    (id: string) => {
      update((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
    },
    [update],
  );

  const addToGoal = useCallback(
    (id: string, amount: number) => {
      update((prev) => ({
        ...prev,
        goals: prev.goals.map((goal) =>
          goal.id === id
            ? {
                ...goal,
                saved: Math.max(0, Math.min(goal.target, goal.saved + amount)),
              }
            : goal,
        ),
      }));
    },
    [update],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      update((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [update],
  );


  const recordUpiPayment = useCallback(
    (input: {
      upiId: string;
      payeeName?: string;
      amount: number;
      categoryId: string;
      accountId: string;
      note?: string;
    }) => {
      if (input.amount <= 0) return;
      const upiId = input.upiId.trim().toLowerCase();
      update((prev) => {
        const transaction: Transaction = {
          id: uid(),
          type: 'expense',
          amount: input.amount,
          categoryId: input.categoryId,
          accountId: input.accountId,
          date: todayISO(),
          note:
            input.note?.trim() ||
            `UPI to ${input.payeeName?.trim() || upiId}`,
          paymentMode: 'UPI',
        };
        const payee: RecentPayee = {
          upiId,
          ...(input.payeeName?.trim()
            ? { name: input.payeeName.trim() }
            : {}),
          lastPaid: todayISO(),
          lastAmount: input.amount,
        };
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
          settings: { ...prev.settings, lastAccountId: input.accountId },
          recentPayees: [
            payee,
            ...prev.recentPayees.filter((r) => r.upiId !== upiId),
          ].slice(0, 12),
        };
      });
    },
    [update],
  );

  const recordUdhaarUpiPayment = useCallback(
    (id: string, amount: number, accountId: string, upiId?: string) => {
      if (amount <= 0) return;
      update((prev) => {
        const entry = prev.udhaar.find((u) => u.id === id);
        if (!entry || entry.settled) return prev;
        const paid = Math.min(amount, udhaarRemaining(entry));
        if (paid <= 0) return prev;
        const cleanUpi = upiId?.trim().toLowerCase();
        const payments = [
          ...entry.payments,
          { id: uid(), amount: paid, date: todayISO(), note: 'Paid via UPI' },
        ];
        const next: UdhaarEntry = {
          ...entry,
          payments,
          ...(cleanUpi ? { upiId: cleanUpi } : {}),
        };
        const transaction: Transaction = {
          id: uid(),
          type: 'expense',
          amount: paid,
          categoryId: 'other',
          accountId,
          date: todayISO(),
          note: `Udhaar repaid · ${entry.name}`,
          paymentMode: 'UPI',
        };
        const recentPayees = cleanUpi
          ? [
              {
                upiId: cleanUpi,
                name: entry.name,
                lastPaid: todayISO(),
                lastAmount: paid,
              },
              ...prev.recentPayees.filter((r) => r.upiId !== cleanUpi),
            ].slice(0, 12)
          : prev.recentPayees;
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
          settings: { ...prev.settings, lastAccountId: accountId },
          udhaar: prev.udhaar.map((u) =>
            u.id === id
              ? { ...next, settled: udhaarRemaining(next) <= 0 }
              : u,
          ),
          recentPayees,
        };
      });
    },
    [update],
  );

  const recordBillUpiPayment = useCallback(
    (id: string, accountId: string) => {
      update((prev) => {
        const bill = prev.bills.find((b) => b.id === id);
        if (!bill || bill.kind !== 'bill') return prev;
        const today = todayISO();
        const transaction: Transaction = {
          id: uid(),
          type: 'expense',
          amount: bill.amount,
          categoryId: bill.categoryId,
          accountId,
          date: today,
          note: bill.name,
          paymentMode: 'UPI',
        };
        let nextDue = nextDueAfter(bill.nextDue, bill.frequency);
        while (nextDue <= today) {
          nextDue = nextDueAfter(nextDue, bill.frequency);
        }
        return {
          ...prev,
          transactions: [transaction, ...prev.transactions],
          settings: { ...prev.settings, lastAccountId: accountId },
          bills: prev.bills.map((b) =>
            b.id === id ? { ...b, nextDue, lastPaid: today } : b,
          ),
        };
      });
    },
    [update],
  );

  const importData = useCallback((json: string): boolean => {
    try {
      const parsed = normalizeData(JSON.parse(json));
      if (!parsed) return false;
      dirtyRef.current = true;
      setData(parsed);
      return true;
    } catch {
      return false;
    }
  }, []);

  const exportData = useCallback(
    (): string => JSON.stringify(dataRef.current, null, 2),
    [],
  );

  const resetData = useCallback(() => {
    dirtyRef.current = true;
    setData(seedData());
  }, []);

  const value = useMemo<HisabStore>(
    () => ({
      data,
      loaded,
      saveAccount,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      addCategory,
      setBudget,
      saveBill,
      deleteBill,
      markBillPaid,
      saveUdhaar,
      deleteUdhaar,
      addUdhaarPayment,
      settleUdhaar,
      savePendingIncome,
      deletePendingIncome,
      markPendingReceived,
      saveGoal,
      deleteGoal,
      addToGoal,
      updateSettings,
      recordUpiPayment,
      recordUdhaarUpiPayment,
      recordBillUpiPayment,
      importData,
      exportData,
      resetData,
    }),
    [
      data,
      loaded,
      saveAccount,
      deleteAccount,
      saveTransaction,
      deleteTransaction,
      addCategory,
      setBudget,
      saveBill,
      deleteBill,
      markBillPaid,
      saveUdhaar,
      deleteUdhaar,
      addUdhaarPayment,
      settleUdhaar,
      savePendingIncome,
      deletePendingIncome,
      markPendingReceived,
      saveGoal,
      deleteGoal,
      addToGoal,
      updateSettings,
      recordUpiPayment,
      recordUdhaarUpiPayment,
      recordBillUpiPayment,
      importData,
      exportData,
      resetData,
    ],
  );

  return <HisabContext.Provider value={value}>{children}</HisabContext.Provider>;
}

export function useHisab(): HisabStore {
  const ctx = useContext(HisabContext);
  if (!ctx) throw new Error('useHisab must be used inside HisabProvider');
  return ctx;
}
