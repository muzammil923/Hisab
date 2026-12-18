import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { feedback } from '../feedback';
import { colors, formatINR } from '../theme';
import { Mascot } from './Mascot';

/**
 * Mockup payment-success screen: confetti, green check, celebrating
 * Hisu with arms, receipt card, lime Done, Share Receipt.
 * Shown only after the user confirms a UPI payment went through
 * (UPI Intent has no callback) or after saving an entry.
 */
export interface SuccessInfo {
  title: string;
  subtitle: string;
  amountLabel: string;
  amount: number;
  pill: string;
  rows: { icon: string; label: string; value: string }[];
  shareText: string;
}

const CONFETTI = [
  { left: '8%', top: 26, bg: colors.lime, rotate: '24deg', round: false },
  { left: '20%', top: 64, bg: colors.lavender, rotate: '-18deg', round: true },
  { left: '84%', top: 30, bg: colors.blue, rotate: '32deg', round: false },
  { left: '72%', top: 70, bg: colors.lime, rotate: '12deg', round: true },
  { left: '90%', top: 110, bg: colors.lavender, rotate: '-26deg', round: false },
  { left: '5%', top: 118, bg: colors.blue, rotate: '18deg', round: true },
  { left: '30%', top: 18, bg: colors.blue, rotate: '-12deg', round: true },
  { left: '62%', top: 14, bg: colors.lavender, rotate: '28deg', round: false },
] as const;

export function PaymentSuccess({
  info,
  onDone,
}: {
  info: SuccessInfo;
  onDone: () => void;
}) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.confettiWrap} pointerEvents="none">
        {CONFETTI.map((c, i) => (
          <View
            key={i}
            style={[
              styles.confetti,
              {
                left: c.left as never,
                top: c.top,
                backgroundColor: c.bg,
                borderRadius: c.round ? 999 : 3,
                transform: [{ rotate: c.rotate }],
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.check}>
        <Ionicons name="checkmark" size={30} color="#FFFFFF" />
      </View>
      <Text style={styles.title}>{info.title}</Text>
      <Text style={styles.subtitle}>{info.subtitle}</Text>
      <View style={styles.mascotWrap}>
        <Mascot size={118} expression="celebrating" arms />
      </View>

      <View style={styles.receipt}>
        <Text style={styles.amountLabel}>{info.amountLabel}</Text>
        <View style={styles.amountRow}>
          <Text style={styles.amount}>{formatINR(info.amount)}</Text>
          <View style={styles.pill}>
            <Ionicons name="checkmark" size={11} color="#2E7D0E" />
            <Text style={styles.pillText}>{info.pill}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        {info.rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name={row.icon as never} size={15} color={colors.muted} />
              <Text style={styles.rowLabel}>{row.label}</Text>
            </View>
            <Text style={styles.rowValue} numberOfLines={1}>
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      <Pressable
        style={styles.done}
        onPress={() => {
          feedback.select();
          onDone();
        }}
      >
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
      <Pressable
        style={styles.share}
        onPress={() => {
          feedback.select();
          Share.share({ message: info.shareText }).catch(() => undefined);
        }}
      >
        <Ionicons name="share-outline" size={15} color={colors.blue} />
        <Text style={styles.shareText}>Share Receipt</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 28,
    alignItems: 'center',
  },
  confettiWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 190,
  },
  confetti: { position: 'absolute', width: 11, height: 11 },
  check: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  title: {
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
    marginTop: 14,
  },
  subtitle: { fontSize: 13, fontWeight: '500', color: colors.muted, marginTop: 4 },
  mascotWrap: { marginTop: 14, marginBottom: 6, alignItems: 'center' },
  receipt: {
    alignSelf: 'stretch',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 18,
    marginTop: 12,
  },
  amountLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  amount: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.9,
    color: colors.text,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.paleLime,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 9,
  },
  pillText: { fontSize: 11, fontWeight: '800', color: '#2E7D0E' },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: 14,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontSize: 13, fontWeight: '600', color: colors.muted },
  rowValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  done: {
    alignSelf: 'stretch',
    backgroundColor: colors.lime,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  doneText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 14,
  },
  shareText: { fontSize: 13, fontWeight: '800', color: colors.blue },
});
