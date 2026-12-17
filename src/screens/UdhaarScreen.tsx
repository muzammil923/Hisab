import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ScreenHeader, Segmented } from '../components/ui';
import { feedback } from '../feedback';
import { udhaarEntries } from '../store';
import { colors, formatINR } from '../theme';

type Direction = 'theyOwe' | 'iOwe';

const toneBg = {
  lavender: colors.lavender,
  lime: colors.lime,
  blue: colors.blue,
} as const;

export function UdhaarScreen() {
  const [direction, setDirection] = useState<Direction>('theyOwe');
  const entries = udhaarEntries.filter((e) => e.direction === direction);
  const total = entries.reduce((sum, e) => sum + e.amount, 0);

  const sendReminders = async () => {
    feedback.select();
    const message = encodeURIComponent(
      'Hi, gentle reminder about the pending amount. Please settle when convenient. Thank you!',
    );
    const url = `https://wa.me/?text=${message}`;
    const canOpen = await Linking.canOpenURL(url).catch(() => false);
    if (canOpen) {
      await Linking.openURL(url);
    } else {
      Alert.alert(
        'WhatsApp not available',
        'Install WhatsApp to send udhaar reminders.',
      );
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title="Udhaar"
        subtitle="Lending & borrowing"
        right={
          <View style={styles.circleBtn}>
            <Ionicons name="add" size={19} color={colors.ink} />
          </View>
        }
      />
      <Segmented
        options={[
          { label: 'They owe me', value: 'theyOwe' },
          { label: 'I owe', value: 'iOwe' },
        ]}
        value={direction}
        onChange={setDirection}
      />

      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total Pending</Text>
        <Text style={styles.totalAmount}>
          {formatINR(direction === 'theyOwe' ? 6200 : total)}
        </Text>
        <View style={styles.totalPill}>
          <Text style={styles.totalPillText}>
            {direction === 'theyOwe' ? '3 people · 1 overdue' : '1 person'}
          </Text>
        </View>
      </View>

      <View style={styles.group}>
        {(direction === 'theyOwe' ? udhaarEntries : entries).map((entry, i, arr) => (
          <View
            key={entry.id}
            style={[styles.row, i === arr.length - 1 && styles.rowLast]}
          >
            <View
              style={[styles.avatar, { backgroundColor: toneBg[entry.tone] }]}
            >
              <Text
                style={[
                  styles.avatarText,
                  { color: entry.tone === 'blue' ? '#FFFFFF' : colors.ink },
                ]}
              >
                {entry.initial}
              </Text>
            </View>
            <View>
              <Text style={styles.rowName}>{entry.name}</Text>
              <Text style={styles.rowDetail}>{entry.detail}</Text>
            </View>
            <Text style={styles.rowAmount}>{formatINR(entry.amount)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.pendingCard}>
        <Text style={styles.pendingLabel}>Pending Client Income</Text>
        <Text style={styles.pendingAmount}>₹15,000</Text>
        <Text style={styles.pendingDetail}>AIIE project · Due 20 December</Text>
      </View>

      <Pressable style={styles.remindBtn} onPress={sendReminders}>
        <Text style={styles.remindText}>Send WhatsApp Reminders</Text>
      </Pressable>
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
  totalPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  totalPillText: { fontSize: 11, fontWeight: '800', color: colors.ink },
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
  avatar: {
    width: 31,
    height: 31,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '800', fontSize: 12 },
  rowName: { fontSize: 13, fontWeight: '600', color: colors.text },
  rowDetail: { fontSize: 11, fontWeight: '500', color: colors.muted, marginTop: 2 },
  rowAmount: {
    marginLeft: 'auto',
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  pendingCard: {
    backgroundColor: colors.lavender,
    borderRadius: 22,
    padding: 16,
    marginBottom: 11,
  },
  pendingLabel: { fontSize: 11, fontWeight: '700', color: '#4B4A54' },
  pendingAmount: {
    fontSize: 21,
    fontWeight: '800',
    color: colors.text,
    marginTop: 6,
  },
  pendingDetail: { fontSize: 11, fontWeight: '500', color: '#4B4A54', marginTop: 2 },
  remindBtn: {
    backgroundColor: colors.ink,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
  },
  remindText: { color: colors.lime, fontSize: 14, fontWeight: '800' },
});
