import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { BudgetRing, Sparkline, WeekBars } from '../components/charts';
import { ScreenHeader } from '../components/ui';
import { useHisab } from '../store';
import { colors, formatINR } from '../theme';

export function DashboardScreen() {
  const { todayTotal, todayCount, weekTotal, balance } = useHisab();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title="Dashboard"
        subtitle="Welcome back, Muzammil"
        right={
          <View style={styles.bell}>
            <Ionicons name="notifications-outline" size={19} color={colors.ink} />
            <View style={styles.bellDot} />
          </View>
        }
      />

      {/* Ink hero card with lime budget ring — no rupee coin */}
      <View style={styles.hero}>
        <View style={[styles.orb, styles.orbLime]} />
        <View style={[styles.orb, styles.orbBlue]} />
        <View style={styles.heroText}>
          <Text style={styles.heroLabel}>Today's Spending</Text>
          <Text style={styles.heroAmount}>{formatINR(todayTotal, 2)}</Text>
          <Text style={styles.heroSub}>
            {todayCount} payments · Balance {formatINR(balance)}
          </Text>
          <View style={styles.pillRow}>
            <View style={[styles.pill, { backgroundColor: colors.lime }]}>
              <Text style={[styles.pillText, { color: colors.ink }]}>
                Safe ₹640/day
              </Text>
            </View>
            <View style={[styles.pill, { backgroundColor: 'rgba(255,255,255,0.13)' }]}>
              <Text style={[styles.pillText, { color: '#FFFFFF' }]}>December</Text>
            </View>
          </View>
        </View>
        <BudgetRing percent={68} />
      </View>

      {/* Stat tiles — no icons, clean left alignment */}
      <View style={styles.tileRow}>
        <View style={[styles.tile, { backgroundColor: colors.blue }]}>
          <Text style={[styles.tileLabel, { color: 'rgba(255,255,255,0.8)' }]}>
            This Week
          </Text>
          <Text style={[styles.tileAmount, { color: '#FFFFFF' }]}>
            {formatINR(weekTotal)}
          </Text>
          <View style={styles.tileMeta}>
            <View style={[styles.pct, { backgroundColor: colors.lime }]}>
              <Text style={[styles.pctText, { color: colors.ink }]}>+12.5%</Text>
            </View>
            <Text style={[styles.vs, { color: 'rgba(255,255,255,0.8)' }]}>
              vs last week
            </Text>
          </View>
          <View style={styles.spark}>
            <Sparkline
              points={[24, 18, 22, 12, 17, 9, 14, 7]}
              stroke="#FFFFFF"
              fill="rgba(255,255,255,0.16)"
              dot={colors.lime}
            />
          </View>
        </View>

        <View style={[styles.tile, { backgroundColor: colors.lavender }]}>
          <Text style={[styles.tileLabel, { color: '#4B4A54' }]}>Money Saved</Text>
          <Text style={[styles.tileAmount, { color: colors.ink }]}>₹1,873</Text>
          <View style={styles.tileMeta}>
            <View style={[styles.pct, { backgroundColor: colors.ink }]}>
              <Text style={[styles.pctText, { color: colors.lime }]}>+18.7%</Text>
            </View>
            <Text style={[styles.vs, { color: '#4B4A54' }]}>vs last week</Text>
          </View>
          <View style={styles.spark}>
            <Sparkline
              points={[26, 21, 23, 15, 18, 11, 14, 8]}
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
        <Text style={styles.aiTitle}>
          You can save ₹2,400 this month by cutting food delivery.
        </Text>
        <Text style={styles.aiSub}>Potential savings based on December</Text>
        <View style={styles.aiButton}>
          <Text style={styles.aiButtonText}>Show me how</Text>
        </View>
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
          <Text style={styles.chartTitle}>Weekly Overview</Text>
          <View style={styles.weekPill}>
            <Text style={styles.weekPillText}>Week</Text>
            <Ionicons name="chevron-down" size={12} color="#FFFFFF" />
          </View>
        </View>
        <WeekBars />
      </LinearGradient>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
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
  pillRow: { flexDirection: 'row', gap: 7, marginTop: 13 },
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
  tileMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 9 },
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
  chartCard: { borderRadius: 24, padding: 17, marginBottom: 11 },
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
});
