import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { feedback } from '../feedback';
import { Mascot, type HisuExpression } from './Mascot';
import { colors } from '../theme';

/**
 * Shared form / sheet primitives for Hisab.
 * Palette: blue #3760F9 · ink #17161B · lime #D2FC59 · lavender #DAD9FB.
 * Line icons only, no emojis, strong contrast.
 */

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------------ */
/* SheetModal                                                          */
/* ------------------------------------------------------------------ */

export function SheetModal({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.sheetRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable
              style={styles.closeButton}
              hitSlop={8}
              accessibilityLabel="Close"
              onPress={() => {
                feedback.select();
                onClose();
              }}
            >
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetContent}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Field                                                               */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        keyboardType={keyboardType}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        autoCorrect={false}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* ChipRow                                                             */
/* ------------------------------------------------------------------ */

export function ChipRow<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            style={[styles.chip, selected && styles.chipOn]}
            onPress={() => {
              feedback.select();
              onChange(opt.value);
            }}
          >
            <Text style={[styles.chipText, selected && styles.chipTextOn]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* PrimaryButton                                                       */
/* ------------------------------------------------------------------ */

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone = 'blue',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'blue' | 'ink' | 'lime';
}) {
  return (
    <Pressable
      disabled={disabled}
      style={[
        styles.primaryButton,
        tone === 'ink' && styles.primaryInk,
        tone === 'lime' && styles.primaryLime,
        disabled && styles.primaryDisabled,
      ]}
      onPress={() => {
        feedback.tab();
        onPress();
      }}
    >
      <Text
        style={[
          styles.primaryText,
          tone === 'ink' && styles.primaryTextInk,
          tone === 'lime' && styles.primaryTextLime,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* ProgressBar                                                         */
/* ------------------------------------------------------------------ */

export function ProgressBar({
  percent,
  color,
}: {
  percent: number;
  color?: string;
}) {
  const safe = Number.isFinite(percent) ? percent : 0;
  const width = Math.max(0, Math.min(100, safe));
  return (
    <View style={styles.progressTrack}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${width}%`,
            backgroundColor: safe > 100 ? colors.red : (color ?? colors.blue),
          },
        ]}
      />
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* EmptyState                                                          */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
  mascot = true,
  expression = 'sleeping',
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Sleeping Hisu by default; set false where a screen already shows him. */
  mascot?: boolean;
  expression?: HisuExpression;
}) {
  return (
    <View style={styles.empty}>
      {mascot ? (
        <View style={styles.emptyMascot}>
          <Mascot size={84} expression={expression} />
        </View>
      ) : (
        <View style={styles.emptyIcon}>
          <Ionicons name={icon} size={26} color={colors.ink} />
        </View>
      )}
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable
          style={styles.emptyAction}
          onPress={() => {
            feedback.select();
            onAction();
          }}
        >
          <Text style={styles.emptyActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* MenuRow                                                             */
/* ------------------------------------------------------------------ */

export function MenuRow({
  icon,
  iconBg,
  iconFg,
  label,
  value,
  onPress,
  last,
}: {
  icon: IconName;
  iconBg: string;
  iconFg: string;
  label: string;
  value?: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      style={[styles.menuRow, !last && styles.menuRowBorder]}
      onPress={() => {
        feedback.select();
        onPress();
      }}
    >
      <View style={[styles.menuIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={19} color={iconFg} />
      </View>
      <Text style={styles.menuLabel} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={styles.menuValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={17} color={colors.faint} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* SectionTitle                                                        */
/* ------------------------------------------------------------------ */

export function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable
          hitSlop={8}
          onPress={() => {
            feedback.select();
            onAction();
          }}
        >
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* confirmAction                                                       */
/* ------------------------------------------------------------------ */

/**
 * Cross-platform destructive confirmation.
 * Web uses the browser confirm dialog; native uses Alert.
 */
export function confirmAction(
  title: string,
  message: string,
  onConfirm: () => void,
): void {
  if (Platform.OS === 'web') {
    const confirmFn = (
      globalThis as { confirm?: (text: string) => boolean }
    ).confirm;
    if (confirmFn && confirmFn(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: 'destructive', onPress: onConfirm },
  ]);
}

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  /* SheetModal */
  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(23,22,27,0.45)',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '92%',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#DDDCE3',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: '#EEEEF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: { paddingBottom: 28 },

  /* Field */
  field: { marginBottom: 14 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#E3E2E8',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  inputMultiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },

  /* ChipRow */
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#EEEEF2',
  },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  chipTextOn: { color: colors.lime },

  /* PrimaryButton */
  primaryButton: {
    height: 52,
    borderRadius: 999,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryInk: { backgroundColor: colors.ink },
  primaryLime: { backgroundColor: colors.lime },
  primaryDisabled: { opacity: 0.45 },
  primaryText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  primaryTextInk: { color: colors.lime },
  primaryTextLime: { color: colors.ink },

  /* ProgressBar */
  progressTrack: {
    height: 9,
    borderRadius: 999,
    backgroundColor: '#EEEEF2',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },

  /* EmptyState */
  empty: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
  },
  emptyMascot: {
    width: 148, height: 148, borderRadius: 74,
    backgroundColor: colors.paleLavender,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 999,
    backgroundColor: colors.lavender,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.text,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
    textAlign: 'center',
    marginTop: 5,
    maxWidth: 280,
    lineHeight: 18,
  },
  emptyAction: {
    marginTop: 14,
    backgroundColor: colors.ink,
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 999,
  },
  emptyActionText: { color: colors.lime, fontSize: 12, fontWeight: '800' },

  /* MenuRow */
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  menuRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  menuValue: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.muted,
    marginRight: 6,
  },

  /* SectionTitle */
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.text,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.blue,
  },
});
