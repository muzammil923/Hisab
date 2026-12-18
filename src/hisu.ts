import type { HisuExpression } from './components/Mascot';
import {
  currentMonthKey,
  daysAgoISO,
  monthKey,
  sumType,
  todayISO,
  udhaarRemaining,
  type HisabData,
} from './store';
import { formatINR } from './theme';

/**
 * Hisu — Hisab's money buddy and USP.
 * Every line is short, friendly and driven by the user's real data.
 * No fake numbers, ever. Brand guide: docs/MASCOT.md.
 */
export const HISU_NAME = 'Hisu';
export const HISU_TAGLINE = 'Hisu keeps your hisab.';
export const HISAB_PREVIEW_URL =
  'https://hisab-muzamuzammil43-5957s-projects.vercel.app';
export const HISU_SHARE_TEXT =
  `Meet Hisu — he keeps my hisab. Expenses, udhaar, pending client ` +
  `income and UPI payments, all in one place. Try Hisab free: ${HISAB_PREVIEW_URL}`;

export interface HisuTip {
  expression: HisuExpression;
  line: string;
}

const GENERIC_LINES = [
  'Hisu keeps your hisab. You just live.',
  'Small entries daily. Big clarity monthly.',
  'Udhaar noted is udhaar half-collected.',
  'Pay, log, relax. Hisu remembers.',
  'Your money, winking back at you.',
];

/** Consecutive days with at least one entry, ending today or yesterday. */
export function loggingStreak(data: HisabData): number {
  const days = new Set(data.transactions.map((t) => t.date));
  let streak = 0;
  let offset = days.has(todayISO()) ? 0 : 1;
  while (days.has(daysAgoISO(offset))) {
    streak += 1;
    offset += 1;
  }
  return streak;
}

/**
 * The one Hisu line for right now, from real data only.
 * Priority: money trouble first, then wins, then gentle nudges.
 */
export function hisuTip(data: HisabData): HisuTip {
  const today = todayISO();
  const tomorrow = daysAgoISO(-1);

  const monthSpent = sumType(
    data.transactions.filter((t) => monthKey(t.date) === currentMonthKey()),
    'expense',
  );
  const budget =
    data.budgets.find((b) => b.categoryId === null)?.amount ?? 0;

  if (budget > 0 && monthSpent > budget) {
    return {
      expression: 'worried',
      line: `Budget crossed by ${formatINR(monthSpent - budget)}. Slow down?`,
    };
  }

  const billDue = data.bills
    .filter((b) => b.active && b.kind === 'bill' && b.nextDue <= tomorrow)
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))[0];
  if (billDue) {
    return {
      expression: 'worried',
      line:
        billDue.nextDue < today
          ? `${billDue.name} bill is overdue. Pay it via UPI?`
          : billDue.nextDue === today
            ? `${billDue.name} bill is due today — ${formatINR(billDue.amount)}.`
            : `${billDue.name} bill is due tomorrow — ${formatINR(billDue.amount)}.`,
    };
  }

  const overdueUdhaar = data.udhaar
    .filter(
      (u) =>
        u.direction === 'theyOwe' &&
        !u.settled &&
        udhaarRemaining(u) > 0 &&
        u.date <= daysAgoISO(30),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (overdueUdhaar) {
    return {
      expression: 'happy',
      line: `${overdueUdhaar.name} owes ${formatINR(udhaarRemaining(overdueUdhaar))} for a while. Hisu can wink at them.`,
    };
  }

  const overdueIncome = data.pendingIncome
    .filter((p) => !p.received && p.dueDate < today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  if (overdueIncome) {
    return {
      expression: 'worried',
      line: `${overdueIncome.client} payment is overdue — ${formatINR(overdueIncome.amount)}.`,
    };
  }

  const completedGoal = data.goals.find(
    (g) => g.target > 0 && g.saved >= g.target,
  );
  if (completedGoal) {
    return {
      expression: 'celebrating',
      line: `${completedGoal.name} goal complete. Hisu is proud.`,
    };
  }

  if (data.transactions.length === 0) {
    return {
      expression: 'sleeping',
      line: 'Hisu is napping. Add your first entry to wake him.',
    };
  }

  const streak = loggingStreak(data);
  if (streak >= 3) {
    return {
      expression: 'celebrating',
      line: `${streak}-day logging streak. Hisu loves this.`,
    };
  }

  if (budget > 0 && monthSpent > 0 && monthSpent < budget) {
    return {
      expression: 'happy',
      line: `Under budget by ${formatINR(budget - monthSpent)}. Keep winking.`,
    };
  }

  const loggedToday = data.transactions.some((t) => t.date === today);
  if (loggedToday) {
    return { expression: 'happy', line: "Today's hisab is noted. Relax." };
  }

  const dayIndex = Math.floor(Date.now() / 86400000);
  return {
    expression: 'happy',
    line: GENERIC_LINES[dayIndex % GENERIC_LINES.length],
  };
}
