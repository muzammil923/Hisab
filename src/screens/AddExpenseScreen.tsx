import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Field,
  PrimaryButton,
  SheetModal,
  confirmAction,
} from '../components/forms';
import { PaymentSuccess, type SuccessInfo } from '../components/PaymentSuccess';
import { Segmented } from '../components/ui';
import { feedback } from '../feedback';
import {
  defaultAccountId,
  todayISO,
  uid,
  useHisab,
  type PaymentMode,
  type Transaction,
  type TxType,
} from '../store';
import { colors, formatINR } from '../theme';

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];

const modeLabel: Record<TxType, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Transfer',
};

export function AddExpenseScreen({
  onClose,
  onSaved,
  initial,
}: {
  onClose: () => void;
  onSaved: () => void;
  initial?: Transaction | null;
}) {
  const { data, saveTransaction, deleteTransaction, addCategory } = useHisab();
  const editing = Boolean(initial);
  const editingTransfer = initial?.type === 'transfer';

  const [mode, setMode] = useState<TxType>(initial?.type ?? 'expense');
  const [amountText, setAmountText] = useState(
    initial ? String(initial.amount) : '0',
  );
  const [categoryId, setCategoryId] = useState<string | null>(
    initial?.categoryId ?? null,
  );
  const [accountId, setAccountId] = useState<string | null>(
    initial?.accountId ?? null,
  );
  const [toAccountId, setToAccountId] = useState<string | null>(
    initial?.toAccountId ?? null,
  );
  // No date picker: new entries are dated today, edits keep their date.
  const date = initial?.date ?? todayISO();
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState('');
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savedInfo, setSavedInfo] = useState<SuccessInfo | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState('');

  const noteRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(
    () => () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
    },
    [],
  );

  const amount = parseFloat(amountText) || 0;

  const kindCategories = useMemo(
    () =>
      mode === 'transfer'
        ? []
        : data.categories.filter((c) => c.kind === mode || c.kind === 'both'),
    [data.categories, mode],
  );
  const selectedCategoryId =
    kindCategories.find((c) => c.id === categoryId)?.id ??
    kindCategories[0]?.id ??
    null;

  // No account picker for expense/income: default silently to the
  // last-used account (else UPI, else first). Transfer picks its own.
  const selectedAccountId =
    data.accounts.find((a) => a.id === accountId)?.id ??
    (mode === 'transfer' ? data.accounts[0]?.id : defaultAccountId(data)) ??
    null;
  const selectedToAccountId =
    data.accounts.find(
      (a) => a.id === toAccountId && a.id !== selectedAccountId,
    )?.id ??
    data.accounts.find((a) => a.id !== selectedAccountId)?.id ??
    null;

  const accountName = (id: string | null) =>
    data.accounts.find((a) => a.id === id)?.name ?? 'No account';

  // Payment mode follows the chosen account — no separate picker needed.
  const paymentMode: PaymentMode =
    data.accounts.find((a) => a.id === selectedAccountId)?.type ?? 'Other';

  const pressKey = (key: string) => {
    feedback.keypad();
    setError('');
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

  const switchMode = (next: TxType) => {
    setMode(next);
    setCategoryId(null);
    setError('');
  };

  const startVoice = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const g = globalThis as any;
    const SpeechRecognitionCtor =
      g.SpeechRecognition ?? g.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setVoiceHint('Voice not available here — type your note');
      noteRef.current?.focus();
      return;
    }
    try {
      const recognition = new SpeechRecognitionCtor();
      recognitionRef.current = recognition;
      recognition.lang =
        data.settings.language === 'ml' ? 'ml-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event: any) => {
        const transcript: string =
          event?.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setNote((prev) =>
            prev.trim() ? `${prev.trim()} ${transcript}` : transcript,
          );
          setVoiceHint('');
        }
      };
      recognition.onerror = () => {
        setListening(false);
        setVoiceHint('Voice not available here — type your note');
        noteRef.current?.focus();
      };
      recognition.onend = () => setListening(false);
      recognition.start();
      setListening(true);
      setVoiceHint('Listening… speak now');
      feedback.select();
    } catch {
      setListening(false);
      setVoiceHint('Voice not available here — type your note');
      noteRef.current?.focus();
    }
  };

  const saveNewCategory = () => {
    const name = newCategoryName.trim();
    if (!name || mode === 'transfer') return;
    const created = addCategory(name, mode);
    setCategoryId(created.id);
    setNewCategoryName('');
    setCatModalOpen(false);
    feedback.success();
  };

  const save = () => {
    if (amount <= 0) {
      setError('Enter an amount above ₹0.');
      return;
    }
    if (!selectedAccountId) {
      setError('Add an account first, then save this entry.');
      return;
    }
    if (mode === 'transfer') {
      if (!selectedToAccountId) {
        setError('Add a second account to make a transfer.');
        return;
      }
      if (selectedAccountId === selectedToAccountId) {
        setError('From and To accounts must be different.');
        return;
      }
    } else if (!selectedCategoryId) {
      setError('Pick a category first.');
      return;
    }

    saveTransaction({
      id: initial?.id ?? uid(),
      type: mode,
      amount,
      categoryId:
        mode === 'transfer'
          ? initial?.categoryId ??
            data.categories.find((c) => c.id === 'other')?.id ??
            data.categories[0]?.id ??
            'other'
          : selectedCategoryId ?? 'other',
      accountId: selectedAccountId,
      toAccountId: mode === 'transfer' ? selectedToAccountId ?? undefined : undefined,
      paymentMode,
      date,
      note: note.trim() ? note.trim() : undefined,
    });
    feedback.success();
    // Mockup success screen: Hisu celebrates with a receipt card.
    const categoryName =
      data.categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Other';
    const now = new Date();
    const dateText =
      now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) +
      ', ' +
      now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    setSavedInfo({
      title:
        mode === 'income'
          ? 'Income Saved'
          : mode === 'transfer'
            ? 'Transfer Done'
            : 'Expense Saved',
      subtitle: 'Hisu noted it. Hisab updated.',
      amountLabel: mode === 'income' ? 'Amount Received' : 'Amount',
      amount,
      pill: 'Saved',
      rows: [
        ...(mode === 'transfer'
          ? [
              { icon: 'swap-horizontal-outline', label: 'From', value: accountName(selectedAccountId) },
              { icon: 'arrow-forward-outline', label: 'To', value: accountName(selectedToAccountId) },
            ]
          : [{ icon: 'pricetag-outline', label: 'Category', value: categoryName }]),
        ...(note.trim()
          ? [{ icon: 'document-text-outline', label: 'Note', value: note.trim() }]
          : []),
        { icon: 'calendar-outline', label: 'Date', value: dateText },
      ],
      shareText: `${mode === 'income' ? 'Received' : mode === 'transfer' ? 'Transferred' : 'Spent'} ${formatINR(amount)}${mode !== 'transfer' ? ` · ${categoryName}` : ''} on ${dateText}. Hisu keeps your hisab.`,
    });
  };

  const finishSave = () => {
    onSaved();
  };

  const remove = () => {
    if (!initial) return;
    confirmAction(
      'Delete this entry?',
      `${modeLabel[initial.type]} of ${formatINR(initial.amount)} will be removed. This cannot be undone.`,
      () => {
        deleteTransaction(initial.id);
        feedback.success();
        onSaved();
      },
    );
  };

  const amountSub =
    mode === 'transfer'
      ? `${accountName(selectedAccountId)} → ${accountName(selectedToAccountId)}`
      : null;

  const accountChips = (
    selectedId: string | null,
    onPick: (id: string) => void,
  ) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollRow}
      style={styles.rowScroll}
    >
      {data.accounts.map((account) => {
        const selected = account.id === selectedId;
        return (
          <Pressable
            key={account.id}
            style={[styles.chip, selected && styles.chipOn]}
            onPress={() => {
              feedback.select();
              onPick(account.id);
            }}
          >
            <Text style={[styles.chipText, selected && styles.chipTextOn]}>
              {account.name}
            </Text>
          </Pressable>
        );
      })}
      {data.accounts.length === 0 ? (
        <Text style={styles.emptyText}>
          No accounts yet. Add one from your profile first.
        </Text>
      ) : null}
    </ScrollView>
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Pressable
          style={styles.circleBtn}
          onPress={onClose}
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={18} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>
          {editing ? 'Edit' : 'Add'} {modeLabel[mode]}
        </Text>
        <Pressable
          style={styles.circleBtn}
          onPress={onClose}
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={18} color={colors.ink} />
        </Pressable>
      </View>

      {!editingTransfer ? (
        <Segmented
          options={
            editing
              ? [
                  { label: 'Expense', value: 'expense' as TxType },
                  { label: 'Income', value: 'income' as TxType },
                ]
              : [
                  { label: 'Expense', value: 'expense' as TxType },
                  { label: 'Income', value: 'income' as TxType },
                  { label: 'Transfer', value: 'transfer' as TxType },
                ]
          }
          value={mode}
          onChange={switchMode}
        />
      ) : null}

      <View style={styles.amountCard}>
        <Text style={styles.amountLabel}>Amount</Text>
        <Text style={styles.amount}>
          {formatINR(amount, amountText.includes('.') ? 2 : 0)}
        </Text>
        {amountSub ? <Text style={styles.amountSub}>{amountSub}</Text> : null}
      </View>

      <View style={styles.group}>
        {mode === 'transfer' ? (
          <>
            <Text style={styles.label}>From account</Text>
            {accountChips(selectedAccountId, setAccountId)}
            <Text style={styles.label}>To account</Text>
            {accountChips(selectedToAccountId, setToAccountId)}
          </>
        ) : (
          <>
            <Text style={styles.label}>Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.scrollRow}
              style={styles.rowScroll}
            >
              {kindCategories.map((category) => {
                const selected = category.id === selectedCategoryId;
                return (
                  <Pressable
                    key={category.id}
                    style={[styles.chip, selected && styles.chipOn]}
                    onPress={() => {
                      feedback.select();
                      setCategoryId(category.id);
                    }}
                  >
                    <Ionicons
                      name={
                        category.icon as React.ComponentProps<
                          typeof Ionicons
                        >['name']
                      }
                      size={13}
                      color={selected ? colors.lime : colors.blue}
                    />
                    <Text
                      style={[styles.chipText, selected && styles.chipTextOn]}
                    >
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                style={[styles.chip, styles.chipAdd]}
                onPress={() => {
                  feedback.select();
                  setCatModalOpen(true);
                }}
              >
                <Ionicons name="add" size={13} color={colors.blue} />
                <Text style={styles.chipAddText}>Category</Text>
              </Pressable>
            </ScrollView>
          </>
        )}

        <View style={styles.noteRow}>
          <TextInput
            ref={noteRef}
            style={styles.noteInput}
            value={note}
            onChangeText={setNote}
            placeholder="Tap the mic to speak, or type a note…"
            placeholderTextColor={colors.faint}
            multiline
          />
          <Pressable
            style={[styles.micBtn, listening && styles.micBtnOn]}
            onPress={startVoice}
            accessibilityLabel={listening ? 'Stop voice note' : 'Voice note'}
          >
            <Ionicons
              name={listening ? 'stop' : 'mic-outline'}
              size={17}
              color={listening ? colors.lime : colors.ink}
            />
          </Pressable>
        </View>
        {voiceHint ? <Text style={styles.voiceHint}>{voiceHint}</Text> : null}
      </View>

      <View style={styles.keypad}>
        {keys.map((key) => (
          <Pressable
            key={key}
            style={styles.key}
            onPress={() => pressKey(key)}
            accessibilityLabel={key === 'back' ? 'Delete digit' : key}
          >
            {key === 'back' ? (
              <Ionicons name="backspace-outline" size={24} color={colors.ink} />
            ) : (
              <Text style={styles.keyText}>{key}</Text>
            )}
          </Pressable>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <PrimaryButton
        label={editing ? 'Save changes' : `Save ${modeLabel[mode]}`}
        onPress={save}
        disabled={amount <= 0}
      />

      {editing ? (
        <Pressable style={styles.deleteBtn} onPress={remove}>
          <Ionicons name="trash-outline" size={15} color={colors.red} />
          <Text style={styles.deleteText}>Delete entry</Text>
        </Pressable>
      ) : null}

      <Modal visible={savedInfo !== null} animationType="slide">
        {savedInfo ? (
          <PaymentSuccess info={savedInfo} onDone={finishSave} />
        ) : null}
      </Modal>

      <SheetModal
        visible={catModalOpen}
        title={`New ${modeLabel[mode].toLowerCase()} category`}
        onClose={() => setCatModalOpen(false)}
      >
        <Field
          label="Category name"
          value={newCategoryName}
          onChangeText={setNewCategoryName}
          placeholder={mode === 'income' ? 'e.g. Freelance' : 'e.g. Groceries'}
        />
        <PrimaryButton
          label="Add Category"
          onPress={saveNewCategory}
          disabled={!newCategoryName.trim()}
        />
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
  },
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
    borderRadius: 26,
    padding: 18,
    alignItems: 'center',
    marginBottom: 11,
  },
  amountLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.62)',
  },
  amount: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.8,
    color: '#FFFFFF',
    marginTop: 6,
  },
  amountSub: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.72)',
    marginTop: 5,
    textAlign: 'center',
  },
  group: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 16,
    marginBottom: 11,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.muted,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 4,
  },
  rowScroll: { marginBottom: 12, marginHorizontal: -16 },
  scrollRow: {
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 16,
    paddingRight: 40,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.1)',
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  chipTextOn: { color: colors.lime },
  chipAdd: {
    backgroundColor: colors.lavender,
    borderColor: colors.lavender,
    borderStyle: 'dashed',
  },
  chipAddText: { fontSize: 12, fontWeight: '800', color: colors.blue },
  emptyText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.1)',
    borderRadius: 18,
    padding: 12,
  },
  noteInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    minHeight: 22,
    padding: 0,
  },
  micBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnOn: { backgroundColor: colors.ink },
  voiceHint: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.blue,
    marginTop: 8,
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: 14,
  },
  key: {
    width: '31.5%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(23,22,27,0.06)',
    borderRadius: 16,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '700', color: colors.text },
  error: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.red,
    marginBottom: 10,
    textAlign: 'center',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(224,49,49,0.35)',
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 10,
  },
  deleteText: { fontSize: 13, fontWeight: '800', color: colors.red },
  savedOverlay: {
    flex: 1,
    backgroundColor: 'rgba(23,22,27,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  savedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingVertical: 26,
    paddingHorizontal: 28,
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  savedTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: colors.text,
    marginTop: 14,
  },
  savedLine: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
    marginTop: 5,
    textAlign: 'center',
  },
});
