import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { feedback } from '../feedback';
import { colors } from '../theme';

export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            style={[styles.segment, selected && styles.segmentOn]}
            onPress={() => {
              feedback.select();
              onChange(opt.value);
            }}
          >
            <Text
              style={[styles.segmentText, selected && styles.segmentTextOn]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginHorizontal: 2,
    marginBottom: 14,
  },
  title: { fontSize: 23, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  subtitle: { fontSize: 12, color: colors.muted, marginTop: 2, fontWeight: '500' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#EEEEF2',
    borderRadius: 999,
    padding: 4,
    marginBottom: 11,
  },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999 },
  segmentOn: { backgroundColor: colors.ink },
  segmentText: { fontSize: 12, fontWeight: '700', color: '#77767F' },
  segmentTextOn: { color: '#FFFFFF' },
});
