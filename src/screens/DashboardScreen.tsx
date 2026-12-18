import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Sparkline } from '../components/charts';
import { MenuRow, SectionTitle, SheetModal } from '../components/forms';
import { Mascot } from '../components/Mascot';
import { feedback } from '../feedback';
import { hisuTip } from '../hisu';
import {
  currentMonthKey,
  daysAgoISO,
  monthKey,
  parseISO,
  sumType,
  todayISO,
  totalBalance,
  txInRange,
  udhaarRemaining,
  useHisab,
} from '../store';
import { colors, formatINR } from '../theme';

/**
 * Dashboard — point-to-point to Muzammil's mockup (18 Dec 2026):
 * Namaste greeting, Meet Hisu card, ink Total Balance card, 4 quick
 * actions, Recent Udhaar, Monthly Flow. All numbers real, local data.
 */
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

export function DashboardScreen({
  onNavigate,
  onAdd,
}: {
  onNavigate: (screen: string) => void;
  onAdd: () => void;
}) {
  const { data, setBudget } = useHisab();
  const { settings } = data;
  const today = todayISO();
  const now = parseISO(today);
  const dateLabel = `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()].slice(0, 3)}`;
  const firstName = settings.name?.trim().split(/\s+/)[0];

  const [hideBalance, setHideBalance] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [flowOffset, setFlowOffset] = useState(0);

  /* Balance + this-month change (real) */
  const balance = totalBalance(data);
  const monthTx = data.transactions.filter(
    (t) => monthKey(t.date) === currentMonthKey(),
  );
  const monthNet = sumType(monthTx, 'income') - sumType(monthTx, 'expense');
  const startBalance = balance - monthNet;
  const monthPct =
    startBalance > 0 ? (monthNet / startBalance) * 100 : null;

  /* Sparkline: cumulative net over last 14 days */
  const sparkPoints: number[] = [];
  let running = 0;
  for (let i = 13; i >= 0; i -= 1) {
    const day = txInRange(data, daysAgoISO(i), daysAgoISO(i));
    running += sumType(day, 'income') - sumType(day, 'expense');
    sparkPoints.push(running);
  }

  const tip = hisuTip(data);
  const sayHiLines = [
    tip.line,
    'Hisu keeps your hisab. You just live.',
    'Udhaar noted is udhaar half-collected.',
  ];

  const hasAlert =
    data.bills.some((b) => b.active && b.nextDue <= daysAgoISO(-3)) ||
    data.pendingIncome.some((p) => !p.received && p.dueDate < today);

  const go = (screen: string) => {
    feedback.tab();
    setMoreOpen(false);
    onNavigate(screen);
  };

  /* Recent udhaar (real, open entries, newest first) */
  const recentUdhaar = data.udhaar
    .filter((u) => !u.settled && udhaarRemaining(u) > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  /* Monthly Flow: weekday totals for selected month */
  const flowDate = new Date(now.getFullYear(), now.getMonth() + flowOffset, 1);
  const flowKey = `${flowDate.getFullYear()}-${String(flowDate.getMonth() + 1).padStart(2, '0')}`;
  const flowTx = data.transactions.filter((t) => monthKey(t.date) === flowKey);
  const weekdayIncome = Array(7).fill(0) as number[];
  const weekdayExpense = Array(7).fill(0) as number[];
  flowTx.forEach((t) => {
    const d = parseISO(t.date).getDay();
    if (t.type === 'income') weekdayIncome[d] += t.amount;
    if (t.type === 'expense') weekdayExpense[d] += t.amount;
  });
  const flowMax = Math.max(...weekdayIncome, ...weekdayExpense, 1);

  /* Onboarding income plan (planning figure, never a transaction) */
  const monthlyIncome = settings.monthlyIncome ?? 0;
  const monthSpent = sumType(monthTx, 'expense');
  const overallBudget =
    data.budgets.find((b) => b.categoryId === null)?.amount ?? 0;
  const planBase = overallBudget > 0 ? overallBudget : monthlyIncome;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const safePerDay = Math.max(0, (planBase - monthSpent) / daysLeft);

  // Scanner is the hero feature (Muzammil, 18 Dec): big Scan & Pay
  // card under Meet Hisu below. Manual "Pay to UPI ID" is a micro
  // feature — only a small link in the More sheet, never equal billing.
  const quickActions = [
    { label: 'Add', icon: 'add', bg: colors.lime, fg: colors.ink, action: () => { feedback.addOpen(); onAdd(); } },
    { label: 'Udhaar', icon: 'time-outline', bg: colors.lavender, fg: colors.ink, action: () => go('udhaar') },
    { label: 'History', icon: 'receipt-outline', bg: colors.paleBlue, fg: colors.ink, action: () => go('history') },
    { label: 'More', icon: 'grid', bg: '#EEEEF2', fg: colors.ink, action: () => { feedback.select(); setMoreOpen(true); } },
  ] as const;

  const moreItems = [
    { label: 'Scan & Pay', icon: 'qr-code-outline', screen: 'scan' },
    { label: 'History', icon: 'time-outline', screen: 'history' },
    { label: 'Accounts', icon: 'wallet-outline', screen: 'accounts' },
    { label: 'Budgets', icon: 'pie-chart-outline', screen: 'budgets' },
    { label: 'Bills & Recurring', icon: 'receipt-outline', screen: 'bills' },
    { label: 'Goals', icon: 'flag-outline', screen: 'goals' },
    { label: 'Reports', icon: 'bar-chart-outline', screen: 'reports' },
    { label: 'Statistics', icon: 'stats-chart-outline', screen: 'stats' },
  ] as const;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Greeting */}
      <View style={styles.greetingRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {firstName ? initials(settings.name) : 'H'}
          </Text>
        </View>
        <View style={styles.greetingText}>
          <Text style={styles.greeting} numberOfLines={1}>
            Namaste{firstName ? `, ${firstName}` : ''}
          </Text>
          <Text style={styles.date}>{dateLabel}</Text>
        </View>
        <Pressable
          style={styles.bell}
          onPress={() => go('bills')}
          accessibilityLabel="Bills and reminders"
        >
          <Ionicons name="notifications-outline" size={19} color={colors.ink} />
          {hasAlert ? <View style={styles.bellDot} /> : null}
        </Pressable>
      </View>

      {/* Meet Hisu */}
      <View style={styles.meetCard}>
        <View style={styles.meetBlob} />
        <View style={styles.meetText}>
          <Text style={styles.meetTitle}>Meet Hisu</Text>
          <Text style={styles.meetSub}>
            {sayHiLines[tipIndex % sayHiLines.length]}
          </Text>
            <Pressable
              style={styles.sayHi}
              onPress={() => {
                feedback.select();
                setTipIndex((i) => i + 1);
              }}
            >
              <Text style={styles.sayHiText}>Say Hi</Text>
              <Ionicons name="arrow-forward" size={12} color={colors.lime} />
            </Pressable>
        </View>
        <View style={styles.meetMascot}>
          <Mascot size={92} expression={tip.expression} />
        </View>
      </View>

      {/* Scan & Pay — the hero action. Scan a QR and the amount
          page opens by itself; Pay then redirects to the chosen app. */}
      <Pressable
        style={styles.scanHero}
        onPress={() => go('scan')}
        accessibilityLabel="Scan and pay any UPI QR code"
      >
        <View style={styles.scanHeroIcon}>
          <Ionicons name="qr-code-outline" size={30} color={colors.lime} />
        </View>
        <View style={styles.scanHeroText}>
          <Text style={styles.scanHeroTitle}>Scan &amp; Pay</Text>
          <Text style={styles.scanHeroSub}>
            Scan any UPI QR — amount page opens, tap Pay, done
          </Text>
        </View>
        <View style={styles.scanHeroArrow}>
          <Ionicons name="arrow-forward" size={17} color={colors.ink} />
        </View>
      </Pressable>

      {/* Total Balance */}
      <View style={styles.balanceCard}>
        <View style={styles.balanceOrb} />
        <View style={styles.balanceTop}>
          <View style={styles.balanceLabelRow}>
            <Text style={styles.balanceLabel}>Total Balance</Text>
            <Pressable
              onPress={() => {
                feedback.select();
                setHideBalance((v) => !v);
              }}
              accessibilityLabel={hideBalance ? 'Show balance' : 'Hide balance'}
              hitSlop={8}
            >
              <Ionicons
                name={hideBalance ? 'eye-off-outline' : 'eye-outline'}
                size={15}
                color="rgba(255,255,255,0.65)"
              />
            </Pressable>
          </View>
          <Pressable style={styles.viewPill} onPress={() => go('accounts')}>
            <Text style={styles.viewText}>View</Text>
            <Ionicons name="arrow-forward" size={11} color={colors.ink} />
          </Pressable>
        </View>
        <Text style={styles.balanceAmount}>
          {hideBalance
            ? '₹ ••••••'
            : `${balance < 0 ? '-' : ''}${formatINR(Math.abs(balance))}`}
        </Text>
        <View style={styles.balanceBottom}>
          {monthPct !== null ? (
            <Text
              style={[
                styles.balancePct,
                monthPct < 0 && { color: '#FF8A8A' },
              ]}
            >
              {monthPct >= 0 ? '▲' : '▼'} {Math.abs(monthPct).toFixed(1)}% this
              month
            </Text>
          ) : (
            <Text style={styles.balancePct}>
              {monthNet >= 0 ? '+' : '-'}
              {formatINR(Math.abs(monthNet))} this month
            </Text>
          )}
          <View style={styles.spark}>
            <Sparkline
              points={sparkPoints}
              stroke={colors.lime}
              fill="rgba(210,252,89,0.14)"
              dot={colors.lime}
            />
          </View>
        </View>
      </View>

      {monthlyIncome > 0 ? (
        <View style={styles.planStrip}>
          <Mascot size={34} expression={monthSpent > monthlyIncome ? 'worried' : 'coin'} />
          <View style={styles.planText}>
            <Text style={styles.planTitle}>
              {formatINR(monthSpent)} of {formatINR(monthlyIncome)} income spent
            </Text>
            <Text style={styles.planSub}>
              {monthSpent > monthlyIncome
                ? 'Over monthly income — Hisu is worried'
                : `Safe to spend ${formatINR(Math.round(safePerDay))}/day`}
            </Text>
          </View>
          {overallBudget <= 0 ? (
            <Pressable
              style={styles.planBtn}
              onPress={() => {
                setBudget(null, monthlyIncome);
                feedback.success();
              }}
            >
              <Text style={styles.planBtnText}>Set budget</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.planBtn} onPress={() => go('budgets')}>
              <Text style={styles.planBtnText}>Budget</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {/* Quick actions */}
      <View style={styles.quickRow}>
        {quickActions.map((a) => (
          <Pressable key={a.label} style={styles.quick} onPress={a.action}>
            <View style={[styles.quickCircle, { backgroundColor: a.bg }]}>
              <Ionicons name={a.icon as never} size={21} color={a.fg} />
            </View>
            <Text style={styles.quickLabel}>{a.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Recent Udhaar */}
      <SectionTitle
        title="Recent Udhaar"
        actionLabel="See all"
        onAction={() => onNavigate('udhaar')}
      />
      <View style={styles.card}>
        {recentUdhaar.length === 0 ? (
          <View style={styles.emptyRow}>
            <Mascot size={40} expression="sleeping" />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>No udhaar yet</Text>
              <Text style={styles.rowSub}>Hisu is resting till then.</Text>
            </View>
            <Pressable style={styles.emptyBtn} onPress={() => go('udhaar')}>
              <Text style={styles.emptyBtnText}>Add</Text>
            </Pressable>
          </View>
        ) : (
          recentUdhaar.map((u, i) => {
            const receive = u.direction === 'theyOwe';
            const d = parseISO(u.date);
            return (
              <Pressable
                key={u.id}
                style={[styles.row, i > 0 && styles.rowBorder]}
                onPress={() => go('udhaar')}
              >
                <View
                  style={[
                    styles.initials,
                    { backgroundColor: receive ? colors.lime : colors.lavender },
                  ]}
                >
                  <Text style={styles.initialsText}>{initials(u.name)}</Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {u.name}
                  </Text>
                  <Text style={styles.rowSub}>
                    {d.getDate()} {MONTHS[d.getMonth()].slice(0, 3)} •{' '}
                    {receive ? 'Lent' : 'Borrowed'}
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.rowAmount}>
                    {formatINR(udhaarRemaining(u))}
                  </Text>
                  <View
                    style={[
                      styles.tag,
                      {
                        backgroundColor: receive
                          ? colors.paleLime
                          : colors.paleBlue,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        { color: receive ? '#2E7D0E' : colors.blue },
                      ]}
                    >
                      {receive ? 'To Receive' : 'To Pay'}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Monthly Flow */}
      <View style={styles.flowCard}>
        <View style={styles.flowHead}>
          <Text style={styles.flowTitle}>Monthly Flow</Text>
          <Pressable
            style={styles.monthPill}
            onPress={() => {
              feedback.select();
              setFlowOffset((o) => (o <= -2 ? 0 : o - 1));
            }}
            accessibilityLabel="Change month"
          >
            <Text style={styles.monthText}>
              {MONTHS[flowDate.getMonth()].slice(0, 3)}
            </Text>
            <Ionicons name="chevron-down" size={12} color={colors.muted} />
          </Pressable>
        </View>
        <View style={styles.bars}>
          {DAY_LETTERS.map((letter, d) => {
            const income = weekdayIncome[d];
            const expense = weekdayExpense[d];
            const value = Math.max(income, expense);
            const height = value > 0 ? Math.max(10, (value / flowMax) * 64) : 8;
            const bg =
              value === 0
                ? '#E7E7EC'
                : income >= expense
                  ? colors.lime
                  : colors.blue;
            return (
              <View key={d} style={styles.barCol}>
                <View style={[styles.bar, { height, backgroundColor: bg }]} />
                <Text style={styles.barLabel}>{letter}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.lime }]} />
            <Text style={styles.legendText}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.blue }]} />
            <Text style={styles.legendText}>Expense</Text>
          </View>
        </View>
      </View>

      {/* More sheet */}
      <SheetModal
        visible={moreOpen}
        title="More"
        onClose={() => setMoreOpen(false)}
      >
        {moreItems.map((item, i) => (
          <MenuRow
            key={item.screen}
            icon={item.icon as never}
            iconBg={i % 3 === 0 ? colors.lime : i % 3 === 1 ? colors.lavender : colors.paleBlue}
            iconFg={colors.ink}
            label={item.label}
            onPress={() => go(item.screen)}
            last={i === moreItems.length - 1}
          />
        ))}
        <Pressable
          style={styles.microPay}
          onPress={() => go('pay')}
          accessibilityLabel="Pay to a UPI ID manually"
        >
          <Text style={styles.microPayText}>No QR? Pay to UPI ID</Text>
          <Ionicons name="chevron-forward" size={13} color={colors.muted} />
        </Pressable>
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 26 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 14 },
  avatar: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.lavender,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '800', color: colors.ink },
  greetingText: { flex: 1, minWidth: 0 },
  greeting: { fontSize: 16.5, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  date: { fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 1 },
  bell: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute', top: 9, right: 10, width: 7, height: 7,
    borderRadius: 4, backgroundColor: colors.red,
  },
  meetCard: {
    backgroundColor: colors.paleLime, borderRadius: 24, padding: 17,
    flexDirection: 'row', alignItems: 'center', overflow: 'hidden', marginBottom: 12,
  },
  meetBlob: {
    position: 'absolute', right: -34, top: -44, width: 150, height: 150,
    borderRadius: 75, backgroundColor: 'rgba(210,252,89,0.55)',
  },
  meetText: { flex: 1, paddingRight: 8 },
  meetTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  meetSub: { fontSize: 12.5, fontWeight: '500', color: '#4B4A54', lineHeight: 17, marginTop: 4 },
  sayHi: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    backgroundColor: colors.ink, borderRadius: 999,
    paddingVertical: 7, paddingHorizontal: 13, marginTop: 11,
  },
  sayHiText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  meetMascot: {},
  scanHero: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.lime, borderRadius: 24,
    paddingVertical: 18, paddingHorizontal: 17, marginBottom: 12,
  },
  scanHeroIcon: {
    width: 58, height: 58, borderRadius: 19, backgroundColor: colors.ink,
    alignItems: 'center', justifyContent: 'center',
  },
  scanHeroText: { flex: 1, minWidth: 0 },
  scanHeroTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.ink },
  scanHeroSub: { fontSize: 12.5, fontWeight: '600', color: 'rgba(23,22,27,0.62)', lineHeight: 17, marginTop: 3 },
  scanHeroArrow: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
  microPay: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, paddingVertical: 14,
  },
  microPayText: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  balanceCard: {
    backgroundColor: colors.ink, borderRadius: 24, padding: 18,
    overflow: 'hidden', marginBottom: 12,
  },
  balanceOrb: {
    position: 'absolute', right: -40, bottom: -70, width: 170, height: 170,
    borderRadius: 85, backgroundColor: 'rgba(210,252,89,0.16)',
  },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balanceLabel: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.65)' },
  viewPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF',
    borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11,
  },
  viewText: { fontSize: 11, fontWeight: '800', color: colors.ink },
  balanceAmount: {
    fontSize: 34, fontWeight: '800', letterSpacing: -1.2,
    color: '#FFFFFF', marginTop: 7,
  },
  balanceBottom: {
    flexDirection: 'row', alignItems: 'flex-end',
    justifyContent: 'space-between', marginTop: 6,
  },
  balancePct: { fontSize: 12, fontWeight: '800', color: colors.lime },
  spark: { width: 118, height: 34 },
  planStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 11,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.border,
    borderRadius: 20, paddingVertical: 11, paddingHorizontal: 13, marginBottom: 16,
  },
  planText: { flex: 1, minWidth: 0 },
  planTitle: { fontSize: 13, fontWeight: '800', color: colors.text },
  planSub: { fontSize: 11.5, fontWeight: '600', color: colors.muted, marginTop: 2 },
  planBtn: {
    backgroundColor: colors.ink, borderRadius: 999,
    paddingVertical: 8, paddingHorizontal: 13,
  },
  planBtnText: { color: colors.lime, fontSize: 11.5, fontWeight: '800' },
  quickRow: {
    flexDirection: 'row', justifyContent: 'space-around', marginBottom: 8,
  },
  quick: { alignItems: 'center', gap: 7, width: 62 },
  quickCircle: {
    width: 52, height: 52, borderRadius: 26,
    alignItems: 'center', justifyContent: 'center',
  },
  quickLabel: { fontSize: 12, fontWeight: '700', color: colors.text },
  card: {
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.border,
    borderRadius: 22, paddingHorizontal: 15, paddingVertical: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  initials: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  initialsText: { fontSize: 13, fontWeight: '800', color: colors.ink },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  rowAmount: { fontSize: 14, fontWeight: '800', color: colors.text },
  tag: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  tagText: { fontSize: 10, fontWeight: '800' },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13 },
  emptyBtn: {
    backgroundColor: colors.ink, borderRadius: 999,
    paddingVertical: 8, paddingHorizontal: 14,
  },
  emptyBtnText: { color: colors.lime, fontSize: 11.5, fontWeight: '800' },
  flowCard: {
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.border,
    borderRadius: 22, padding: 16, marginTop: 14,
  },
  flowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flowTitle: { fontSize: 14.5, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  monthPill: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: '#F2F2F5', borderRadius: 999,
    paddingVertical: 5, paddingHorizontal: 10,
  },
  monthText: { fontSize: 11.5, fontWeight: '700', color: colors.muted },
  bars: {
    flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between',
    marginTop: 16, paddingHorizontal: 4,
  },
  barCol: { alignItems: 'center', gap: 7, width: 30 },
  bar: { width: 15, borderRadius: 5 },
  barLabel: { fontSize: 11, fontWeight: '600', color: colors.muted },
  legend: { flexDirection: 'row', gap: 18, marginTop: 13 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11.5, fontWeight: '600', color: colors.muted },
});
