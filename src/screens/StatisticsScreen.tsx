import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { ScreenHeader, Segmented } from '../components/ui';
import { colors } from '../theme';

type Period = 'week' | 'month' | 'year';

const bars: { ghost: number; solid: number; color: string }[] = [
  { ghost: 46, solid: 56, color: '#FFFFFF' },
  { ghost: 30, solid: 44, color: '#FFFFFF' },
  { ghost: 18, solid: 34, color: colors.lime },
  { ghost: 38, solid: 50, color: '#FFFFFF' },
  { ghost: 24, solid: 40, color: colors.blue },
  { ghost: 42, solid: 54, color: '#FFFFFF' },
];

const categories = [
  { label: 'Groceries', amount: '₹6,240', icon: 'cart-outline' as const, bg: colors.blue, fg: '#FFFFFF' },
  { label: 'Rent & Bills', amount: '₹5,400', icon: 'home-outline' as const, bg: colors.lime, fg: colors.ink },
  { label: 'Transport', amount: '₹2,700', icon: 'car-outline' as const, bg: colors.lavender, fg: colors.ink },
];

export function StatisticsScreen() {
  const [period, setPeriod] = useState<Period>('month');

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title="Statistics"
        subtitle="December 2026"
        right={
          <View style={styles.circleBtn}>
            <Ionicons name="ellipsis-horizontal" size={18} color={colors.ink} />
          </View>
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

      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total Spending</Text>
        <Text style={styles.totalAmount}>₹23,550</Text>
        <View style={styles.deltaPill}>
          <Text style={styles.deltaText}>▼ 4.2% vs November</Text>
        </View>
        <Svg width="100%" height={76} viewBox="0 0 240 76" style={styles.bars}>
          {bars.map((b, i) => (
            <React.Fragment key={i}>
              <Line
                x1={18 + i * 36}
                y1={72}
                x2={18 + i * 36}
                y2={b.ghost}
                stroke="rgba(255,255,255,0.18)"
                strokeWidth={15}
                strokeLinecap="round"
              />
              <Line
                x1={18 + i * 36}
                y1={72}
                x2={18 + i * 36}
                y2={b.solid}
                stroke={b.color}
                strokeWidth={15}
                strokeLinecap="round"
              />
            </React.Fragment>
          ))}
        </Svg>
      </View>

      <View style={styles.splitCard}>
        <Text style={styles.splitLabel}>Category Split</Text>
        <View style={styles.splitBar}>
          <View style={{ width: '36%', backgroundColor: colors.blue }} />
          <View style={{ width: '30%', backgroundColor: colors.lime }} />
          <View style={{ width: '18%', backgroundColor: colors.ink }} />
          <View style={{ width: '16%', backgroundColor: colors.lavender }} />
        </View>
        {categories.map((c) => (
          <View key={c.label} style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: c.bg }]}>
              <Ionicons name={c.icon} size={16} color={c.fg} />
            </View>
            <Text style={styles.rowLabel}>{c.label}</Text>
            <Text style={styles.rowAmount}>{c.amount}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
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
    borderRadius: 22,
    padding: 16,
    marginBottom: 11,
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
  splitCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    padding: 16,
    marginBottom: 11,
  },
  splitLabel: { fontSize: 11, fontWeight: '700', color: '#4B4A54' },
  splitBar: {
    flexDirection: 'row',
    height: 11,
    borderRadius: 999,
    overflow: 'hidden',
    marginVertical: 12,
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
  rowLabel: { fontSize: 13, fontWeight: '600', color: colors.text },
  rowAmount: {
    marginLeft: 'auto',
    fontSize: 13,
    fontWeight: '700',
    color: colors.faint,
  },
});
