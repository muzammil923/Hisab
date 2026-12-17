import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type Category =
  | 'Food'
  | 'Travel'
  | 'Work'
  | 'Shopping'
  | 'Bills'
  | 'Udhaar'
  | 'Other';

export interface Expense {
  id: string;
  amount: number;
  category: Category;
  note?: string;
  createdAt: number;
}

export interface UdhaarEntry {
  id: string;
  name: string;
  detail: string;
  amount: number;
  direction: 'theyOwe' | 'iOwe';
  initial: string;
  tone: 'lavender' | 'lime' | 'blue';
}

interface HisabState {
  expenses: Expense[];
  todayTotal: number;
  todayCount: number;
  weekTotal: number;
  balance: number;
  addExpense: (amount: number, category: Category, note?: string) => void;
}

const STORAGE_KEY = 'hisab.expenses.v1';

/** Seed data matching the approved mockup numbers (today ₹320, 3 payments). */
const seedExpenses: Expense[] = [
  { id: 'seed-1', amount: 240, category: 'Food', note: 'Food · UPI', createdAt: Date.now() },
  { id: 'seed-2', amount: 80, category: 'Travel', note: 'Auto · Cash', createdAt: Date.now() },
  { id: 'seed-3', amount: 0, category: 'Other', note: 'Opening balance entry', createdAt: Date.now() },
];

export const udhaarEntries: UdhaarEntry[] = [
  { id: 'u1', name: 'Ramesh', detail: 'Since 5 December', amount: 2000, direction: 'theyOwe', initial: 'R', tone: 'lavender' },
  { id: 'u2', name: 'Shop credit', detail: 'Since 10 December', amount: 4200, direction: 'theyOwe', initial: 'S', tone: 'lime' },
  { id: 'u3', name: 'Arun', detail: 'Partial ₹500 received', amount: 1500, direction: 'iOwe', initial: 'A', tone: 'blue' },
];

const BASE_WEEK_TOTAL = 3240;
const BASE_BALANCE = 18450;
const BASE_TODAY = 320;

const HisabContext = createContext<HisabState | null>(null);

export function HisabProvider({ children }: { children: React.ReactNode }) {
  const [expenses, setExpenses] = useState<Expense[]>(seedExpenses);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw) as Expense[];
          if (Array.isArray(parsed) && parsed.length > 0) setExpenses(parsed);
        }
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(expenses)).catch(
        () => undefined,
      );
    }
  }, [expenses, loaded]);

  const addExpense = useCallback(
    (amount: number, category: Category, note?: string) => {
      setExpenses((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          amount,
          category,
          note,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
    },
    [],
  );

  const value = useMemo<HisabState>(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const today = expenses.filter((e) => e.createdAt >= startOfDay.getTime());
    const todayTotal = today.reduce((sum, e) => sum + e.amount, 0);
    const addedBeyondSeed = Math.max(0, todayTotal - BASE_TODAY);
    return {
      expenses,
      todayTotal,
      todayCount: today.length,
      weekTotal: BASE_WEEK_TOTAL + addedBeyondSeed,
      balance: BASE_BALANCE - addedBeyondSeed,
      addExpense,
    };
  }, [expenses, addExpense]);

  return <HisabContext.Provider value={value}>{children}</HisabContext.Provider>;
}

export function useHisab(): HisabState {
  const ctx = useContext(HisabContext);
  if (!ctx) throw new Error('useHisab must be used inside HisabProvider');
  return ctx;
}
