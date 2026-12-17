import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { ScreenHeader } from '../components/ui';
import {
  initFeedback,
  isFeedbackEnabled,
  setFeedbackEnabled,
} from '../feedback';
import { colors } from '../theme';

const rows = [
  { label: 'Premium', value: '₹499/year', icon: 'card-outline' as const, bg: colors.lime, fg: colors.ink },
  { label: 'Export hisab', value: 'PDF / Excel', icon: 'download-outline' as const, bg: colors.lavender, fg: colors.ink },
  { label: 'App lock', value: 'Face ID', icon: 'lock-closed-outline' as const, bg: colors.ink, fg: colors.lime },
  { label: 'Language', value: 'English', icon: 'globe-outline' as const, bg: colors.blue, fg: '#FFFFFF' },
  { label: 'Reminders', value: 'On', icon: 'notifications-outline' as const, bg: '#EEEEF2', fg: colors.ink },
];

export function ProfileScreen() {
  const [feedbackOn, setFeedbackOn] = useState(isFeedbackEnabled());

  useEffect(() => {
    initFeedback().then(setFeedbackOn).catch(() => undefined);
  }, []);

  const toggleFeedback = (value: boolean) => {
    setFeedbackOn(value);
    void setFeedbackEnabled(value);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Profile" subtitle="Account & settings" />

      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>M</Text>
        </View>
        <View>
          <Text style={styles.name}>Muzammil</Text>
          <Text style={styles.plan}>Free plan · Bengaluru</Text>
        </View>
        <View style={styles.premiumPill}>
          <Text style={styles.premiumText}>Go Premium</Text>
        </View>
      </View>

      <View style={styles.group}>
        {rows.map((row) => (
          <View key={row.label} style={styles.row}>
            <View style={[styles.rowIcon, { backgroundColor: row.bg }]}>
              <Ionicons name={row.icon} size={16} color={row.fg} />
            </View>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <Text style={styles.rowValue}>{row.value} ›</Text>
          </View>
        ))}
        <View style={[styles.row, styles.rowLast]}>
          <View style={[styles.rowIcon, { backgroundColor: colors.lime }]}>
            <Ionicons name="volume-high-outline" size={16} color={colors.ink} />
          </View>
          <Text style={styles.rowLabel}>Sound & Haptics</Text>
          <Switch
            value={feedbackOn}
            onValueChange={toggleFeedback}
            trackColor={{ false: '#D8D7DE', true: colors.ink }}
            thumbColor={feedbackOn ? colors.lime : '#FFFFFF'}
            style={styles.switch}
          />
        </View>
      </View>

      <View style={styles.promoCard}>
        <Text style={styles.promoLabel}>Powered by OneGuy</Text>
        <Text style={styles.promoTitle}>
          Introduce a client.{'\n'}We deliver. You earn.
        </Text>
        <View style={styles.joinPill}>
          <Text style={styles.joinText}>Join free</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  profileCard: {
    backgroundColor: colors.blue,
    borderRadius: 22,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 11,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.blue, fontWeight: '800', fontSize: 19 },
  name: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  plan: { color: 'rgba(255,255,255,0.78)', fontWeight: '600', fontSize: 12, marginTop: 2 },
  premiumPill: {
    marginLeft: 'auto',
    backgroundColor: colors.lime,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  premiumText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  group: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 11,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(23,22,27,0.07)',
  },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { fontSize: 13, fontWeight: '600', color: colors.text },
  rowValue: {
    marginLeft: 'auto',
    fontSize: 13,
    fontWeight: '700',
    color: colors.faint,
  },
  switch: { marginLeft: 'auto' },
  promoCard: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 16,
    marginBottom: 11,
  },
  promoLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.62)' },
  promoTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    marginTop: 6,
  },
  joinPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginTop: 11,
  },
  joinText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
});
