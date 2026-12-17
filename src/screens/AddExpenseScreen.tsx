import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { feedback } from '../feedback';
import { useHisab, type Category } from '../store';
import { colors, formatINR } from '../theme';

const categories: Category[] = [
  'Food',
  'Travel',
  'Work',
  'Shopping',
  'Bills',
  'Udhaar',
];
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];

export function AddExpenseScreen({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const { addExpense } = useHisab();
  const [amountText, setAmountText] = useState('500');
  const [category, setCategory] = useState<Category>('Food');

  const amount = parseFloat(amountText) || 0;

  const pressKey = (key: string) => {
    feedback.keypad();
    setAmountText((prev) => {
      if (key === 'back') return prev.length > 1 ? prev.slice(0, -1) : '0';
      if (key === '.') return prev.includes('.') ? prev : prev + '.';
      if (prev === '0') return key;
      if (prev.replace('.', '').length >= 9) return prev;
      const decimals = prev.split('.')[1];
      if (decimals !== undefined && decimals.length >= 2) return prev;
      return prev + key;
    });
  };

  const save = () => {
    if (amount <= 0) return;
    addExpense(amount, category);
    feedback.success();
    onSaved();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable style={styles.circleBtn} onPress={onClose} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={18} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>Add Expense</Text>
        <Pressable style={styles.circleBtn} onPress={onClose} accessibilityLabel="Close">
          <Ionicons name="close" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.amountCard}>
        <Text style={styles.amountLabel}>Amount</Text>
        <Text style={styles.amount}>{formatINR(amount)}</Text>
        <Text style={styles.amountSub}>Today · UPI</Text>
      </View>

      <View style={styles.chips}>
        {categories.map((c) => {
          const selected = c === category;
          return (
            <Pressable
              key={c}
              style={[styles.chip, selected && styles.chipOn]}
              onPress={() => {
                feedback.select();
                setCategory(c);
              }}
            >
              <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                {c}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.voiceRow}>
        <View style={styles.voiceIcon}>
          <Ionicons name="mic-outline" size={16} color={colors.ink} />
        </View>
        <Text style={styles.voiceText}>Tap to speak, or type a note…</Text>
      </View>

      <View style={styles.keypad}>
        {keys.map((key) => (
          <Pressable
            key={key}
            style={styles.key}
            onPress={() => pressKey(key)}
            accessibilityLabel={key === 'back' ? 'Delete' : key}
          >
            {key === 'back' ? (
              <Ionicons name="backspace-outline" size={24} color={colors.ink} />
            ) : (
              <Text style={styles.keyText}>{key}</Text>
            )}
          </Pressable>
        ))}
      </View>

      <Pressable
        style={[styles.saveBtn, amount <= 0 && styles.saveBtnDisabled]}
        onPress={save}
      >
        <Text style={styles.saveText}>Save Expense</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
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
  amountCard: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    marginBottom: 14,
  },
  amountLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.62)' },
  amount: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1.8,
    color: '#FFFFFF',
    marginTop: 6,
  },
  amountSub: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.66)',
    marginTop: 5,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 11 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.08)',
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.lime },
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    padding: 14,
    marginBottom: 14,
  },
  voiceIcon: {
    width: 31,
    height: 31,
    borderRadius: 10,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceText: { fontSize: 13, fontWeight: '600', color: colors.muted },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: 16,
  },
  key: {
    width: '31.5%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.06)',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '700', color: colors.text },
  saveBtn: {
    backgroundColor: colors.blue,
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: colors.blue,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.32,
    shadowRadius: 22,
    elevation: 8,
  },
  saveBtnDisabled: { opacity: 0.45 },
  saveText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
