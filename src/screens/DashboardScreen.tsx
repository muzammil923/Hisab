import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BudgetRing, Sparkline, WeekBars } from '../components/charts';
import { SectionTitle } from '../components/forms';
import { Mascot } from '../components/Mascot';
import { ScreenHeader } from '../components/ui';
import { feedback } from '../feedback';
import {
  accountBalance,
  categoryById,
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
  type AccountType,
  type Category,
} from '../store';
import { colors, formatINR } from '../theme';
import { isValidUpiId } from '../upi';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const prettyDate = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;

/** Ink text on light fills (lime/lavender), white on dark fills. */
function onColor(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#FFFFFF';
  const v = parseInt(m[1], 16);
  const lum =
    0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return lum > 150 ? colors.ink : '#FFFFFF';
}

const ACCOUNT_ICONS: Record<AccountType, string> = {
  Cash: 'cash-outline',
  Bank: 'business-outline',
  UPI: 'phone-portrait-outline',
  Card: 'card-outline',
};

const pctChange = (cur: number, prev: number): number =>
  prev !== 0 ? ((cur - prev) / Math.abs(prev)) * 100 : 0;
const fmtPct = (p: number): string =>
  `${p > 0 ? '+' : p < 0 ? '-' : ''}${Math.abs(p).toFixed(1)}%`;
/** Invert so a bigger-spend day dips the line, like the mockup. */
const invert = (vals: number[]) => {
  const max = Math.max(...vals, 0);
  return vals.map((v) => max - v);
};

export function DashboardScreen({
  onNavigate,
  onAdd,
}: {
  onNavigate: (screen: string) => void;
  onAdd: () => void;
}) {
  const { data, updateSettings } = useHisab();
  const { settings } = data;
  const ml = settings.language === 'ml';

  const today = todayISO();
  const monthName = MONTHS[Number(today.slice(5, 7)) - 1];

  /* ------------------------------ hero ------------------------------ */
  const todayTx = txInRange(data, today, today);
  const todayTotal = sumType(todayTx, 'expense');
  const todayCount = todayTx.filter((t) => t.type === 'expense').length;
  const balance = totalBalance(data);

  const monthTx = data.transactions.filter(
    (t) => monthKey(t.date) === currentMonthKey(),
  );
  const monthSpent = sumType(monthTx, 'expense');
  const overallBudget =
    data.budgets.find((b) => b.categoryId === null)?.amount ?? 0;

  const now = parseISO(today);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, daysInMonth - now.getDate() + 1);
  const safePerDay =
    overallBudget > 0
      ? Math.round(Math.max(0, overallBudget - monthSpent) / daysLeftInMonth)
      : 0;
  const budgetPercent =
    overallBudget > 0 ? Math.round((monthSpent / overallBudget) * 100) : 0;

  /* --------------------------- week tiles --------------------------- */
  const last7 = Array.from({ length: 7 }, (_, i) => daysAgoISO(6 - i));
  const dailyExpense = last7.map((d) =>
    sumType(txInRange(data, d, d), 'expense'),
  );
  const dailyNet = last7.map((d) => {
    const dayTx = txInRange(data, d, d);
    return sumType(dayTx, 'income') - sumType(dayTx, 'expense');
  });
  const weekExpense = dailyExpense.reduce((s, v) => s + v, 0);
  const weekSaved = dailyNet.reduce((s, v) => s + v, 0);
  const prevWeekTx = txInRange(data, daysAgoISO(13), daysAgoISO(7));
  const prevWeekExpense = sumType(prevWeekTx, 'expense');
  const prevWeekSaved = sumType(prevWeekTx, 'income') - prevWeekExpense;

  /* ------------------------------ AI card ---------------------------- */
  const byCategory = new Map<string, number>();
  monthTx
    .filter((t) => t.type === 'expense')
    .forEach((t) =>
      byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount),
    );
  const topEntry = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
  const topCategory: Category | undefined = topEntry
    ? categoryById(data, topEntry[0])
    : undefined;
  const potentialSaving = topEntry
    ? Math.round((topEntry[1] * 0.3) / 100) * 100
    : 0;
  const hasSpending = monthSpent > 0;
  const aiTitle =
    topEntry && potentialSaving > 0
      ? `You can save ${formatINR(potentialSaving)} this month by cutting ${topCategory?.name ?? 'your top category'}.`
      : hasSpending
        ? 'Keep tracking — Hisab AI will spot where you can save.'
        : 'Add your first expense and Hisab will spot where you can save.';

  /* ------------------------------ bell dot --------------------------- */
  const in3Days = daysAgoISO(-3);
  const udhaarOverdueBefore = daysAgoISO(30);
  const hasAlert =
    data.bills.some((b) => b.active && b.nextDue <= in3Days) ||
    data.udhaar.some(
      (u) =>
        !u.settled &&
        udhaarRemaining(u) > 0 &&
        u.date <= udhaarOverdueBefore,
    ) ||
    data.pendingIncome.some((p) => !p.received && p.dueDate < today);

  /* ----------------------------- upcoming ---------------------------- */
  const upcoming = [
    ...data.bills
      .filter((b) => b.active)
      .map((b) => ({
        key: `bill-${b.id}`,
        title: b.name,
        sub: b.kind === 'income' ? 'Recurring income' : 'Bill',
        due: b.nextDue,
        amount: b.amount,
        icon: b.kind === 'income' ? 'cash-outline' : 'receipt-outline',
        bg: b.kind === 'income' ? colors.lime : colors.lavender,
      })),
    ...data.pendingIncome
      .filter((p) => !p.received)
      .map((p) => ({
        key: `pending-${p.id}`,
        title: p.project || p.client,
        sub: `Pending income · ${p.client}`,
        due: p.dueDate,
        amount: p.amount,
        icon: 'hourglass-outline',
        bg: colors.lime,
      })),
  ]
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);

  const recent = [...data.transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const go = (screen: string) => {
    feedback.tab();
    onNavigate(screen);
  };

  /* ------------------------- first-run setup ------------------------ */
  const [setupName, setSetupName] = useState('');
  const [setupUpi, setSetupUpi] = useState('');
  const showSetup =
    !settings.name?.trim() && !settings.ownUpiId && !settings.setupDismissed;
  const saveSetup = () => {
    const name = setupName.trim();
    const upi = setupUpi.trim().toLowerCase();
    if (!name && !isValidUpiId(upi)) return;
    updateSettings({
      ...(name ? { name } : {}),
      ...(isValidUpiId(upi) ? { ownUpiId: upi } : {}),
      setupDismissed: true,
    });
    feedback.success();
  };

  const quickActions = [
    { label: 'Pay UPI', icon: 'qr-code-outline', screen: 'pay', bg: colors.green },
    { label: 'History', icon: 'time-outline', screen: 'history', bg: colors.blue },
    { label: 'Budgets', icon: 'pie-chart-outline', screen: 'budgets', bg: colors.lime },
    { label: 'Bills', icon: 'receipt-outline', screen: 'bills', bg: colors.lavender },
    { label: 'Goals', icon: 'flag-outline', screen: 'goals', bg: colors.green },
    { label: 'Reports', icon: 'bar-chart-outline', screen: 'reports', bg: colors.ink },
    { label: 'Accounts', icon: 'wallet-outline', screen: 'accounts', bg: colors.blue },
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title={ml ? 'ഡാഷ്‌ബോർഡ്' : 'Dashboard'}
        subtitle={
          settings.name?.trim()
            ? `Welcome back, ${settings.name.trim()}`
            : 'Your money, in one place'
        }
        right={
          <View style={styles.headerBtns}>
            <Pressable
              style={[styles.bell, styles.addBtn]}
              onPress={() => {
                feedback.addOpen();
                onAdd();
              }}
              accessibilityLabel="Add transaction"
            >
              <Ionicons name="add" size={20} color={colors.ink} />
            </Pressable>
            <Pressable
              style={styles.bell}
              onPress={() => go('bills')}
              accessibilityLabel="Bills and reminders"
            >
              <Ionicons name="notifications-outline" size={19} color={colors.ink} />
              {hasAlert ? <View style={styles.bellDot} /> : null}
            </Pressable>
          </View>
        }
      />

      {/* First-run setup — dismissible, never blocking */}
      {showSetup ? (
        <View style={styles.setupCard}>
          <View style={styles.setupHead}>
            <View style={styles.setupTitleRow}>
              <Mascot size={38} />
              <Text style={styles.setupTitle}>Make Hisab yours</Text>
            </View>
            <Pressable
              onPress={() => {
                feedback.select();
                updateSettings({ setupDismissed: true });
              }}
              accessibilityLabel="Dismiss setup"
              hitSlop={8}
            >
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          </View>
          <Text style={styles.setupSub}>
            Your name and UPI ID stay on this phone. No account needed.
          </Text>
          <TextInput
            style={styles.setupInput}
            value={setupName}
            onChangeText={setSetupName}
            placeholder="Your name"
            placeholderTextColor={colors.faint}
          />
          <TextInput
            style={styles.setupInput}
            value={setupUpi}
            onChangeText={(t) => setSetupUpi(t.trim())}
            placeholder="Your UPI ID (optional)"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            style={[
              styles.setupBtn,
              !setupName.trim() && !isValidUpiId(setupUpi.trim()) &&
                styles.setupBtnDisabled,
            ]}
            onPress={saveSetup}
          >
            <Text style={styles.setupBtnText}>Save</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Ink hero card with lime budget ring — no rupee coin */}
      <View style={styles.hero}>
        <View style={[styles.orb, styles.orbLime]} />
        <View style={[styles.orb, styles.orbBlue]} />
        <View style={styles.heroText}>
          <Text style={styles.heroLabel}>
            {ml ? 'ഇന്നത്തെ ചെലവ്' : "Today's Spending"}
          </Text>
          <Text style={styles.heroAmount}>{formatINR(todayTotal, 2)}</Text>
          <Text style={styles.heroSub}>
            {todayCount} payments · Balance {formatINR(balance)}
          </Text>
          <View style={styles.pillRow}>
            {overallBudget > 0 ? (
              <View style={[styles.pill, { backgroundColor: colors.lime }]}>
                <Text style={[styles.pillText, { color: colors.ink }]}>
                  Safe {formatINR(safePerDay)}/day
                </Text>
              </View>
            ) : (
              <Pressable
                style={[styles.pill, { backgroundColor: colors.lime }]}
                onPress={() => go('budgets')}
              >
                <Text style={[styles.pillText, { color: colors.ink }]}>
                  Set monthly budget
                </Text>
              </Pressable>
            )}
            <View style={[styles.pill, { backgroundColor: 'rgba(255,255,255,0.13)' }]}>
              <Text style={[styles.pillText, { color: '#FFFFFF' }]}>{monthName}</Text>
            </View>
          </View>
        </View>
        <BudgetRing percent={budgetPercent} />
      </View>

      {/* Stat tiles — no icons, clean left alignment */}
      <View style={styles.tileRow}>
        <View style={[styles.tile, { backgroundColor: colors.blue }]}>
          <Text style={[styles.tileLabel, { color: 'rgba(255,255,255,0.8)' }]}>
            {ml ? 'ഈ ആഴ്ച' : 'This Week'}
          </Text>
          <Text style={[styles.tileAmount, { color: '#FFFFFF' }]}>
            {formatINR(weekExpense)}
          </Text>
          <View style={styles.tileMeta}>
            <View style={[styles.pct, { backgroundColor: colors.lime }]}>
              <Text style={[styles.pctText, { color: colors.ink }]}>
                {fmtPct(pctChange(weekExpense, prevWeekExpense))}
              </Text>
            </View>
            <Text style={[styles.vs, { color: 'rgba(255,255,255,0.8)' }]}>
              vs last week
            </Text>
          </View>
          <View style={styles.spark}>
            <Sparkline
              points={invert(dailyExpense)}
              stroke="#FFFFFF"
              fill="rgba(255,255,255,0.16)"
              dot={colors.lime}
            />
          </View>
        </View>

        <View style={[styles.tile, { backgroundColor: colors.lavender }]}>
          <Text style={[styles.tileLabel, { color: '#4B4A54' }]}>
            {ml ? 'ലാഭിച്ച പണം' : 'Money Saved'}
          </Text>
          <Text style={[styles.tileAmount, { color: colors.ink }]}>
            {weekSaved < 0 ? '-' : ''}
            {formatINR(Math.abs(weekSaved))}
          </Text>
          <View style={styles.tileMeta}>
            <View style={[styles.pct, { backgroundColor: colors.ink }]}>
              <Text style={[styles.pctText, { color: colors.lime }]}>
                {fmtPct(pctChange(weekSaved, prevWeekSaved))}
              </Text>
            </View>
            <Text style={[styles.vs, { color: '#4B4A54' }]}>vs last week</Text>
          </View>
          <View style={styles.spark}>
            <Sparkline
              points={invert(dailyNet)}
              stroke={colors.ink}
              fill="rgba(23,22,27,0.10)"
              dot={colors.ink}
            />
          </View>
        </View>
      </View>

      {/* Hisab AI card */}
      <View style={styles.aiCard}>
        <View style={styles.aiTag}>
          <Ionicons name="sparkles" size={11} color={colors.lime} />
          <Text style={styles.aiTagText}>HISAB AI</Text>
        </View>
        <Text style={styles.aiTitle}>{aiTitle}</Text>
        <Text style={styles.aiSub}>
          {hasSpending
            ? `Potential savings based on ${monthName}`
            : 'Insights come from your real spending'}
        </Text>
        <Pressable
          style={styles.aiButton}
          onPress={() => {
            feedback.select();
            if (hasSpending) onNavigate('budgets');
            else onAdd();
          }}
        >
          <Text style={styles.aiButtonText}>
            {hasSpending ? 'Show me how' : 'Add expense'}
          </Text>
        </Pressable>
        <View style={styles.aiCircleLime} />
        <View style={styles.aiCircleInk} />
      </View>

      {/* Weekly Overview */}
      <LinearGradient
        colors={[colors.greenLight, colors.green]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.chartCard}
      >
        <View style={styles.chartHead}>
          <Text style={styles.chartTitle}>
            {ml ? 'ആഴ്ച അവലോകനം' : 'Weekly Overview'}
          </Text>
          <Pressable style={styles.weekPill} onPress={() => go('stats')}>
            <Text style={styles.weekPillText}>Week</Text>
            <Ionicons name="chevron-down" size={12} color="#FFFFFF" />
          </Pressable>
        </View>
        <WeekBars
          values={dailyExpense}
          labels={last7.map((d) => DAYS[parseISO(d).getDay()])}
        />
      </LinearGradient>

      {/* Accounts */}
      <SectionTitle
        title="Accounts"
        actionLabel="See all"
        onAction={() => onNavigate('accounts')}
      />
      <View style={styles.card}>
        {data.accounts.length === 0 ? (
          <View style={styles.emptyRow}>
            <Ionicons name="wallet-outline" size={20} color={colors.muted} />
            <Text style={styles.emptyRowText}>No accounts yet.</Text>
            <Pressable style={styles.emptyBtn} onPress={() => go('accounts')}>
              <Text style={styles.emptyBtnText}>Add account</Text>
            </Pressable>
          </View>
        ) : (
          data.accounts.map((account, i) => {
            const bal = accountBalance(data, account.id);
            return (
              <Pressable
                key={account.id}
                style={[styles.row, i > 0 && styles.rowBorder]}
                onPress={() => go('accounts')}
              >
                <View style={[styles.rowIcon, { backgroundColor: account.color }]}>
                  <Ionicons
                    name={ACCOUNT_ICONS[account.type] as any}
                    size={16}
                    color={onColor(account.color)}
                  />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {account.name}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {account.type}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>
                  {bal < 0 ? '-' : ''}
                  {formatINR(Math.abs(bal))}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>

      {/* Quick actions */}
      <SectionTitle title="Quick actions" />
      <View style={styles.quickGrid}>
        {quickActions.map((action) => (
          <Pressable
            key={action.screen}
            style={styles.quickTile}
            onPress={() => go(action.screen)}
          >
            <View style={[styles.quickIcon, { backgroundColor: action.bg }]}>
              <Ionicons
                name={action.icon as any}
                size={18}
                color={onColor(action.bg)}
              />
            </View>
            <Text style={styles.quickLabel}>{action.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Upcoming */}
      <SectionTitle
        title="Upcoming"
        actionLabel="See all"
        onAction={() => onNavigate('bills')}
      />
      <Pressable style={styles.card} onPress={() => go('bills')}>
        {upcoming.length === 0 ? (
          <View style={styles.emptyRow}>
            <Ionicons name="receipt-outline" size={20} color={colors.muted} />
            <Text style={styles.emptyRowText}>Nothing due soon.</Text>
            <Pressable style={styles.emptyBtn} onPress={() => go('bills')}>
              <Text style={styles.emptyBtnText}>Add bill</Text>
            </Pressable>
          </View>
        ) : (
          upcoming.map((item, i) => {
            const overdue = item.due < today;
            const dueLabel = overdue
              ? `Overdue · ${prettyDate(item.due)}`
              : item.due === today
                ? 'Due today'
                : `Due ${prettyDate(item.due)}`;
            return (
              <View
                key={item.key}
                style={[styles.row, i > 0 && styles.rowBorder]}
              >
                <View style={[styles.rowIcon, { backgroundColor: item.bg }]}>
                  <Ionicons name={item.icon as any} size={16} color={colors.ink} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.rowSub, overdue && styles.overdueText]}
                    numberOfLines={1}
                  >
                    {item.sub} · {dueLabel}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatINR(item.amount)}</Text>
              </View>
            );
          })
        )}
      </Pressable>

      {/* Recent transactions */}
      <SectionTitle
        title="Recent transactions"
        actionLabel="See all"
        onAction={() => onNavigate('history')}
      />
      <View style={styles.card}>
        {recent.length === 0 ? (
          <View style={styles.emptyRow}>
            <Ionicons name="time-outline" size={20} color={colors.muted} />
            <Text style={styles.emptyRowText}>No transactions yet.</Text>
            <Pressable
              style={styles.emptyBtn}
              onPress={() => {
                feedback.addOpen();
                onAdd();
              }}
            >
              <Text style={styles.emptyBtnText}>Add first</Text>
            </Pressable>
          </View>
        ) : (
          recent.map((t, i) => {
            const cat = categoryById(data, t.categoryId);
            const bg = cat?.color ?? colors.blue;
            const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';
            const amountColor =
              t.type === 'income'
                ? '#2E7D0E'
                : t.type === 'expense'
                  ? colors.red
                  : colors.blue;
            return (
              <Pressable
                key={t.id}
                style={[styles.row, i > 0 && styles.rowBorder]}
                onPress={() => go('history')}
              >
                <View style={[styles.rowIcon, { backgroundColor: bg }]}>
                  <Ionicons
                    name={(cat?.icon ?? 'pricetag-outline') as any}
                    size={16}
                    color={onColor(bg)}
                  />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {t.note || cat?.name || 'Transaction'}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {cat?.name ?? 'Other'} · {prettyDate(t.date)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: amountColor }]}>
                  {sign}
                  {formatINR(t.amount)}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  bell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: { backgroundColor: colors.lime, borderColor: colors.lime },
  bellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.red,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: 26,
    padding: 19,
    marginBottom: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 10,
  },
  orb: { position: 'absolute', borderRadius: 999 },
  orbLime: {
    right: -46,
    top: -46,
    width: 150,
    height: 150,
    backgroundColor: 'rgba(210,252,89,0.17)',
  },
  orbBlue: {
    right: 52,
    bottom: -64,
    width: 110,
    height: 110,
    backgroundColor: 'rgba(55,96,249,0.28)',
  },
  heroText: { maxWidth: '68%' },
  heroLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.62)' },
  heroAmount: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -1.4,
    color: '#FFFFFF',
    marginVertical: 7,
  },
  heroSub: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.72)' },
  pillRow: { flexDirection: 'row', gap: 7, marginTop: 13, flexWrap: 'wrap' },
  pill: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '800' },
  tileRow: { flexDirection: 'row', gap: 11, marginBottom: 11 },
  tile: { flex: 1, borderRadius: 22, padding: 16, overflow: 'hidden' },
  tileLabel: { fontSize: 11, fontWeight: '700', lineHeight: 14 },
  tileAmount: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 24,
    marginTop: 10,
  },
  tileMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 9, flexWrap: 'wrap' },
  pct: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 999 },
  pctText: { fontSize: 11, fontWeight: '800', lineHeight: 13 },
  vs: { fontSize: 11, fontWeight: '700', lineHeight: 13 },
  spark: { marginTop: 12 },
  aiCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 26,
    padding: 18,
    marginBottom: 11,
    overflow: 'hidden',
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 3,
  },
  aiTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.ink,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  aiTagText: {
    color: colors.lime,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  aiTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.4,
    lineHeight: 22,
    color: colors.text,
    marginTop: 11,
    maxWidth: '76%',
  },
  aiSub: { fontSize: 12, color: colors.muted, marginTop: 8, fontWeight: '500' },
  aiButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.ink,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    marginTop: 13,
  },
  aiButtonText: { color: colors.lime, fontSize: 11, fontWeight: '800' },
  aiCircleLime: {
    position: 'absolute',
    right: -24,
    bottom: -24,
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.lime,
  },
  aiCircleInk: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.ink,
  },
  chartCard: { borderRadius: 24, padding: 17, marginBottom: 4 },
  chartHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  chartTitle: { fontWeight: '800', letterSpacing: -0.3, color: colors.greenDark },
  weekPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.greenDark,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  weekPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
    paddingVertical: 14,
    lineHeight: 18,
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  emptyRowText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.muted },
  emptyBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  emptyBtnText: { color: colors.lime, fontSize: 11, fontWeight: '800' },
  setupCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 11,
  },
  setupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  setupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  setupTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  setupSub: { fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 4, marginBottom: 12 },
  setupInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 9,
    backgroundColor: colors.bg,
  },
  setupBtn: {
    backgroundColor: colors.ink,
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 2,
  },
  setupBtnDisabled: { opacity: 0.35 },
  setupBtnText: { color: colors.lime, fontSize: 13, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: colors.text },
  rowSub: { fontSize: 11.5, fontWeight: '500', color: colors.muted, marginTop: 2 },
  overdueText: { color: colors.red, fontWeight: '700' },
  rowAmount: { fontSize: 13.5, fontWeight: '800', color: colors.text },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: {
    width: '31.5%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 8,
  },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { fontSize: 12, fontWeight: '800', color: colors.text },
});
