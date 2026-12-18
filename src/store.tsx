import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { UPI_APP_IDS } from './upi';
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
 * hard-coded display numbers and no dummy/seed data. A fresh start is
 * completely clean (₹0 everywhere) apart from preset categories and
 * four ₹0 default accounts. All data is stored only on the user's
 * phone via AsyncStorage (browser localStorage in the web preview) —
 * no server, no account, no sign-up.
 */

export type AccountType = 'Cash' | 'Bank' | 'UPI' | 'Card';
export type TxType = 'expense' | 'income' | 'transfer';
export type PaymentMode = 'UPI' | 'Cash' | 'Card' | 'Bank' | 'Other';
export type Language = 'en' | 'ml';

/** Biggest money-management headache, chosen in onboarding. */
export type MoneyProblem =
  | 'forgetSpending'
  | 'udhaarForgotten'
  | 'clientPayments'
  | 'budgetBreaks'
  | 'billsSurprise';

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
  /**
   * Last UPI app chosen in the "Pay with" picker. Shown first with a
   * "Last used" tag — the picker still always appears; Hisab never
   * redirects straight to a default payment app.
   */
  lastUpiApp?: string;
  /** First-run setup prompt (name + UPI ID) was dismissed. */
  setupDismissed?: boolean;
  /** Onboarding (welcome → problem → income) completed. */
  onboarded?: boolean;
  /** Biggest money headache from onboarding; personalises Hisu. */
  moneyProblem?: MoneyProblem;
  /**
   * Usual monthly income from onboarding — a planning figure only.
   * Never counted as a transaction, so recording real income later
   * cannot double-count it.
   */
  monthlyIncome?: number;
  /** User said their income varies month to month. */
  incomeVaries?: boolean;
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
/* Preset categories + clean first-run state (no dummy data)          */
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

/**
 * Clean first-run state: zero dummy data. Only preset categories and
 * four default accounts (Cash/UPI/Bank/Card) at ₹0 opening balance,
 * all editable/deletable. No budget, no name, no UPI ID.
 */
export function cleanData(): HisabData {
  return {
    accounts: [
      { id: 'cash', name: 'Cash', type: 'Cash', openingBalance: 0, color: '#65D91F' },
      { id: 'upi', name: 'UPI', type: 'UPI', openingBalance: 0, color: '#17161B' },
      { id: 'bank', name: 'Bank', type: 'Bank', openingBalance: 0, color: '#3760F9' },
      { id: 'card', name: 'Card', type: 'Card', openingBalance: 0, color: '#DAD9FB' },
    ],
    categories: presetCategories.map((c) => ({ ...c })),
    transactions: [],
    budgets: [],
    bills: [],
    udhaar: [],
    pendingIncome: [],
    goals: [],
    settings: {
      name: '',
      language: 'en',
      pin: null,
      reminders: true,
      premium: false,
      onboarded: false,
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
const MONEY_PROBLEMS: MoneyProblem[] = [
  'forgetSpending',
  'udhaarForgotten',
  'clientPayments',
  'budgetBreaks',
  'billsSurprise',
];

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
      name: optStr(settings.name) ?? '',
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
      ...(optStr(settings.lastUpiApp) &&
      UPI_APP_IDS.includes(optStr(settings.lastUpiApp) as string)
        ? { lastUpiApp: optStr(settings.lastUpiApp) }
        : {}),
      ...(settings.setupDismissed === true ? { setupDismissed: true } : {}),
      // Backward compatible: data saved before onboarding existed.
      // Anyone who already uses Hisab (entries, name, UPI, dismissed
      // setup, non-zero opening balance) is never forced through it;
      // a truly fresh ₹0 start sees onboarding once.
      onboarded:
        settings.onboarded === true ||
        (settings.onboarded === undefined &&
          (normTransactions.length > 0 ||
            normUdhaar.length > 0 ||
            normBills.length > 0 ||
            normPending.length > 0 ||
            normGoals.length > 0 ||
            normBudgets.length > 0 ||
            !!optStr(settings.name) ||
            !!optStr(settings.ownUpiId) ||
            settings.setupDismissed === true ||
            normAccounts.some((a) => a.openingBalance !== 0))),
      ...(MONEY_PROBLEMS.includes(settings.moneyProblem as MoneyProblem)
        ? { moneyProblem: settings.moneyProblem as MoneyProblem }
        : {}),
      ...(isNum(settings.monthlyIncome) && settings.monthlyIncome > 0
        ? { monthlyIncome: settings.monthlyIncome }
        : {}),
      ...(settings.incomeVaries === true ? { incomeVaries: true } : {}),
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

/**
 * STABLE KEY — do not change on future builds. On native this is
 * phone storage; on web AsyncStorage writes window.localStorage
 * synchronously, so refresh/close/reopen keeps all data.
 */
const STORAGE_KEY = 'hisab.data.v3';
/** Older keys held dummy/seed data; wiped once, only if v3 is absent. */
const LEGACY_STORAGE_KEYS = ['hisab.data.v2', 'hisab.data.v1'];

const HisabContext = createContext<HisabStore | null>(null);

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((entry) => entry.id === item.id);
  if (index === -1) return [item, ...list];
  const next = [...list];
  next[index] = item;
  return next;
}

export function HisabProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<HisabData>(() => cleanData());
  const [loaded, setLoaded] = useState(false);
  // Only persist after a real mutation (or the one-time clean-state
  // write on first launch/migration), so a load can never overwrite
  // stored data.
  const dirtyRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (cancelled) return;
        if (raw) {
          // Real user data exists: load it, touch nothing else. The
          // dummy-data migration below can never run again, so a
          // refresh can never erase real data.
          try {
            const parsed = normalizeData(JSON.parse(raw));
            if (parsed) {
              setData(parsed);
              return;
            }
          } catch {
            // Corrupt storage: fall through to the clean state.
          }
        } else {
          // One-time migration: older versions stored dummy/seed data
          // under legacy keys. Wipe them so the phone starts clean.
          await Promise.all(
            LEGACY_STORAGE_KEYS.map((key) =>
              AsyncStorage.removeItem(key).catch(() => undefined),
            ),
          );
          if (cancelled) return;
        }
        // First launch (or corrupt data): persist the clean state once
        // so later launches load it instead of re-initialising.
        dirtyRef.current = true;
        setData(cleanData());
      } catch {
        // Storage unavailable: run in-memory rather than crash.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Save immediately on every mutation (not on unmount). On web the
  // underlying localStorage write is synchronous.
  useEffect(() => {
    if (loaded && dirtyRef.current) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(
        () => undefined,
      );
    }
  }, [data, loaded]);

  // Extra safety on web: flush again when the tab is hidden/closed.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const flush = () => {
      if (dirtyRef.current) {
        AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(dataRef.current),
        ).catch(() => undefined);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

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
    setData(cleanData());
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
