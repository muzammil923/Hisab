import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { ProgressBar } from '../components/forms';
import { ScreenHeader, Segmented } from '../components/ui';
import { feedback } from '../feedback';
import {
  categoryById,
  daysAgoISO,
  parseISO,
  sumType,
  todayISO,
  txInRange,
  useHisab,
} from '../store';
import { colors, formatINR } from '../theme';

type Period = 'week' | 'month' | 'year';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');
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

interface Bucket {
  label: string;
  /** Inclusive ISO range for the current period. */
  from: string;
  to: string;
  /** Inclusive ISO range for the matching previous-period bucket (ghost bar). */
  prevFrom: string;
  prevTo: string;
}

export function StatisticsScreen({
  onNavigate,
}: {
  onNavigate: (screen: string) => void;
}) {
  const { data } = useHisab();
  const [period, setPeriod] = useState<Period>('month');
  const ml = data.settings.language === 'ml';

  const today = todayISO();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)); // 1-12

  /* ------------------------- period definition ------------------------ */
  let subtitle = '';
  let prevLabel = '';
  let buckets: Bucket[] = [];
  let rangeFrom = '';
  let rangeTo = today;
  let prevFrom = '';
  let prevTo = '';

  if (period === 'week') {
    rangeFrom = daysAgoISO(6);
    prevFrom = daysAgoISO(13);
    prevTo = daysAgoISO(7);
    subtitle = `${prettyDate(rangeFrom)} – ${prettyDate(today)}`;
    prevLabel = 'last week';
    buckets = Array.from({ length: 7 }, (_, i) => {
      const d = daysAgoISO(6 - i);
      const pd = daysAgoISO(13 - i);
      return {
        label: DAYS[parseISO(d).getDay()],
        from: d,
        to: d,
        prevFrom: pd,
        prevTo: pd,
      };
    });
  } else if (period === 'month') {
    const mk = (y: number, m: number) => `${y}-${pad(m)}`;
    const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();
    const prevY = month === 1 ? year - 1 : year;
    const prevM = month === 1 ? 12 : month - 1;
    rangeFrom = `${mk(year, month)}-01`;
    rangeTo = `${mk(year, month)}-${pad(daysIn(year, month))}`;
    prevFrom = `${mk(prevY, prevM)}-01`;
    prevTo = `${mk(prevY, prevM)}-${pad(daysIn(prevY, prevM))}`;
    subtitle = `${MONTHS[month - 1]} ${year}`;
    prevLabel = MONTHS[prevM - 1];
    // Six chunks across the month (1–5, 6–10, … 26–end).
    const dim = daysIn(year, month);
    const pdim = daysIn(prevY, prevM);
    buckets = Array.from({ length: 6 }, (_, i) => {
      const startDay = i * 5 + 1;
      const endDay = i === 5 ? dim : startDay + 4;
      const pEndDay = i === 5 ? pdim : Math.min(pdim, startDay + 4);
      return {
        label: `${startDay}–${endDay}`,
        from: `${mk(year, month)}-${pad(startDay)}`,
        to: `${mk(year, month)}-${pad(endDay)}`,
        prevFrom: `${mk(prevY, prevM)}-${pad(startDay)}`,
        prevTo: `${mk(prevY, prevM)}-${pad(pEndDay)}`,
      };
    });
  } else {
    rangeFrom = `${year}-01-01`;
    rangeTo = `${year}-12-31`;
    prevFrom = `${year - 1}-01-01`;
    prevTo = `${year - 1}-12-31`;
    subtitle = `${year}`;
    prevLabel = `${year - 1}`;
    // Six two-month buckets.
    buckets = Array.from({ length: 6 }, (_, i) => {
      const m1 = i * 2 + 1;
      const m2 = m1 + 1;
      const lastDay = new Date(year, m2, 0).getDate();
      const pLastDay = new Date(year - 1, m2, 0).getDate();
      return {
        label: `${MONTHS[m1 - 1].slice(0, 3)}–${MONTHS[m2 - 1].slice(0, 3)}`,
        from: `${year}-${pad(m1)}-01`,
        to: `${year}-${pad(m2)}-${pad(lastDay)}`,
        prevFrom: `${year - 1}-${pad(m1)}-01`,
        prevTo: `${year - 1}-${pad(m2)}-${pad(pLastDay)}`,
      };
    });
  }

  const periodTx = txInRange(data, rangeFrom, rangeTo);
  const totalSpending = sumType(periodTx, 'expense');
  const totalIncome = sumType(periodTx, 'income');
  const prevSpending = sumType(txInRange(data, prevFrom, prevTo), 'expense');
  const net = totalIncome - totalSpending;

  const deltaPct =
    prevSpending > 0
      ? ((totalSpending - prevSpending) / prevSpending) * 100
      : 0;
  const deltaText =
    prevSpending === 0 && totalSpending === 0
      ? `No spending vs ${prevLabel}`
      : prevSpending === 0
        ? `First spending vs ${prevLabel}`
        : `${deltaPct < 0 ? '▼' : '▲'} ${Math.abs(deltaPct).toFixed(1)}% vs ${prevLabel}`;

  /* ------------------------------ bar chart --------------------------- */
  const bucketValues = buckets.map((b) => ({
    label: b.label,
    solid: sumType(txInRange(data, b.from, b.to), 'expense'),
    ghost: sumType(txInRange(data, b.prevFrom, b.prevTo), 'expense'),
  }));
  const chartMax = Math.max(
    ...bucketValues.flatMap((b) => [b.solid, b.ghost]),
    0,
  );
  const order = bucketValues
    .map((b, i) => ({ v: b.solid, i }))
    .sort((a, b) => b.v - a.v)
    .map((o) => o.i);
  const tallest = order[0];
  const second = order[1];
  const chartW = 252;
  const chartH = 76;
  const slot = chartW / bucketValues.length;
  const barStroke = bucketValues.length > 6 ? 13 : 15;
  const yFor = (v: number) =>
    chartMax > 0 ? 72 - Math.max(v > 0 ? 6 : 0, (v / chartMax) * 64) : 72;

  /* --------------------------- category split ------------------------- */
  const byCategory = new Map<string, number>();
  periodTx
    .filter((t) => t.type === 'expense')
    .forEach((t) =>
      byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount),
    );
  const splitAll = [...byCategory.entries()]
    .map(([key, amount]) => {
      const cat = categoryById(data, key);
      return {
        key,
        name: cat?.name ?? 'Other',
        icon: cat?.icon ?? 'pricetag-outline',
        amount,
        color: cat?.color ?? colors.blue,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  const splitRest = splitAll.slice(6).reduce((s, c) => s + c.amount, 0);
  const splitRows =
    splitRest > 0
      ? [
          ...splitAll.slice(0, 6),
          {
            key: '__other',
            name: 'Other',
            icon: 'ellipsis-horizontal-circle-outline',
            amount: splitRest,
            color: colors.lavender,
          },
        ]
      : splitAll.slice(0, 6);

  const topSpending = periodTx
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const goHistory = () => {
    feedback.tab();
    onNavigate('history');
  };
  const flowMax = Math.max(totalIncome, totalSpending, 1);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title={ml ? 'സ്ഥിതിവിവരക്കണക്ക്' : 'Statistics'}
        subtitle={subtitle}
        right={
          <Pressable
            style={styles.circleBtn}
            onPress={() => {
              feedback.tab();
              onNavigate('reports');
            }}
            accessibilityLabel="Reports"
          >
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.ink} />
          </Pressable>
        }
      />
      <Segmented
        options={[
          { label: 'Week', value: 'week' },
          { label: 'Month', value: 'month' },
          { label: 'Year', value: 'year' },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {/* Total spending + ghost/solid bars (ghost = previous period) */}
      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total Spending</Text>
        <Text style={styles.totalAmount}>{formatINR(totalSpending)}</Text>
        <View style={styles.deltaPill}>
          <Text style={styles.deltaText}>{deltaText}</Text>
        </View>
        <Svg
          width="100%"
          height={chartH}
          viewBox={`0 0 ${chartW} ${chartH}`}
          style={styles.bars}
        >
          {bucketValues.map((b, i) => {
            const x = slot * i + slot / 2;
            const solidColor =
              i === tallest && b.solid > 0
                ? colors.lime
                : i === second && b.solid > 0
                  ? colors.blue
                  : '#FFFFFF';
            return (
              <React.Fragment key={`${b.label}-${i}`}>
                <Line
                  x1={x}
                  y1={72}
                  x2={x}
                  y2={yFor(b.ghost)}
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth={barStroke}
                  strokeLinecap="round"
                />
                <Line
                  x1={x}
                  y1={72}
                  x2={x}
                  y2={yFor(b.solid)}
                  stroke={solidColor}
                  strokeWidth={barStroke}
                  strokeLinecap="round"
                />
              </React.Fragment>
            );
          })}
        </Svg>
        <View style={styles.barLabels}>
          {bucketValues.map((b, i) => (
            <Text
              key={`${b.label}-${i}`}
              style={[styles.barLabel, { width: `${100 / bucketValues.length}%` }]}
              numberOfLines={1}
            >
              {b.label}
            </Text>
          ))}
        </View>
      </View>

      {/* Income vs Expense */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Income vs Expense</Text>
        {totalIncome === 0 && totalSpending === 0 ? (
          <Text style={styles.emptyText}>
            No income or expenses in this period yet.
          </Text>
        ) : (
          <>
            <View style={styles.flowRow}>
              <Text style={styles.flowLabel}>Income</Text>
              <Text style={[styles.flowAmount, { color: '#2E7D0E' }]}>
                {formatINR(totalIncome)}
              </Text>
            </View>
            <View style={styles.flowBar}>
              <ProgressBar
                percent={(totalIncome / flowMax) * 100}
                color={colors.green}
              />
            </View>
            <View style={[styles.flowRow, { marginTop: 4 }]}>
              <Text style={styles.flowLabel}>Expense</Text>
              <Text style={[styles.flowAmount, { color: colors.red }]}>
                {formatINR(totalSpending)}
              </Text>
            </View>
            <View style={styles.flowBar}>
              <ProgressBar
                percent={(totalSpending / flowMax) * 100}
                color={colors.blue}
              />
            </View>
            {period === 'month' && (data.settings.monthlyIncome ?? 0) > 0 ? (
              <View style={styles.planRow}>
                <Text style={styles.planText}>
                  Monthly income (planned) {formatINR(data.settings.monthlyIncome ?? 0)}
                  {' · '}spent{' '}
                  {Math.round(
                    (totalSpending / (data.settings.monthlyIncome ?? 1)) * 100,
                  )}
                  % of it. Planning figure only, not counted above.
                </Text>
              </View>
            ) : null}
            <View style={styles.netRow}>
              <Text style={styles.flowLabel}>Net</Text>
              <View
                style={[
                  styles.netPill,
                  { backgroundColor: net >= 0 ? colors.lime : colors.ink },
                ]}
              >
                <Text
                  style={[
                    styles.netText,
                    { color: net >= 0 ? colors.ink : colors.lime },
                  ]}
                >
                  {net < 0 ? '-' : '+'}
                  {formatINR(Math.abs(net))}
                </Text>
              </View>
            </View>
          </>
        )}
      </View>

      {/* Category Split */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Category Split</Text>
        {splitRows.length === 0 || totalSpending === 0 ? (
          <Text style={styles.emptyText}>
            No expenses in this period. Add one and the split will appear here.
          </Text>
        ) : (
          <>
            <View style={styles.splitBar}>
              {splitRows.map((c) => (
                <View
                  key={c.key}
                  style={{
                    width: `${(c.amount / totalSpending) * 100}%`,
                    backgroundColor: c.color,
                  }}
                />
              ))}
            </View>
            {splitRows.map((c) => (
              <Pressable key={c.key} style={styles.row} onPress={goHistory}>
                <View style={[styles.rowIcon, { backgroundColor: c.color }]}>
                  <Ionicons
                    name={c.icon as any}
                    size={16}
                    color={onColor(c.color)}
                  />
                </View>
                <Text style={styles.rowLabel} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={styles.rowPercent}>
                  {((c.amount / totalSpending) * 100).toFixed(1)}%
                </Text>
                <Text style={styles.rowAmount}>{formatINR(c.amount)}</Text>
              </Pressable>
            ))}
          </>
        )}
      </View>

      {/* Top spending */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Top Spending</Text>
        {topSpending.length === 0 ? (
          <Text style={styles.emptyText}>Nothing spent in this period yet.</Text>
        ) : (
          topSpending.map((t, i) => {
            const cat = categoryById(data, t.categoryId);
            const bg = cat?.color ?? colors.blue;
            return (
              <Pressable
                key={t.id}
                style={[styles.row, i === 0 && { marginTop: 4 }]}
                onPress={goHistory}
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
                    {t.note || cat?.name || 'Expense'}
                  </Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {cat?.name ?? 'Other'} · {prettyDate(t.date)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: colors.red }]}>
                  -{formatINR(t.amount)}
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
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalCard: {
    backgroundColor: colors.ink,
    borderRadius: 24,
    padding: 17,
    marginBottom: 11,
    overflow: 'hidden',
  },
  totalLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.62)' },
  totalAmount: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1.2,
    color: '#FFFFFF',
    marginVertical: 6,
  },
  deltaPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  deltaText: { fontSize: 11, fontWeight: '800', color: colors.ink },
  bars: { marginTop: 14 },
  barLabels: { flexDirection: 'row', marginTop: 7 },
  barLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 11,
  },
  cardLabel: { fontSize: 11, fontWeight: '700', color: '#4B4A54' },
  emptyText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
    marginTop: 10,
    lineHeight: 18,
  },
  flowRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  flowLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  flowAmount: { fontSize: 14, fontWeight: '800' },
  flowBar: { marginTop: 7, marginBottom: 8 },
  planRow: {
    backgroundColor: colors.paleLime, borderRadius: 14,
    paddingVertical: 10, paddingHorizontal: 12, marginTop: 10,
  },
  planText: { fontSize: 12, fontWeight: '700', color: colors.ink, lineHeight: 17 },
  netRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  netPill: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999 },
  netText: { fontSize: 12, fontWeight: '800' },
  splitBar: {
    flexDirection: 'row',
    height: 11,
    borderRadius: 999,
    overflow: 'hidden',
    marginVertical: 12,
    backgroundColor: '#EEEEF2',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 8,
  },
  rowIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.text },
  rowTitle: { fontSize: 13, fontWeight: '600', color: colors.text },
  rowSub: { fontSize: 11.5, fontWeight: '500', color: colors.muted, marginTop: 2 },
  rowPercent: { fontSize: 12, fontWeight: '700', color: colors.faint },
  rowAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
    minWidth: 64,
    textAlign: 'right',
  },
});
