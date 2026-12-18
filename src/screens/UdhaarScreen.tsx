import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  EmptyState,
  Field,
  PrimaryButton,
  ProgressBar,
  SectionTitle,
  SheetModal,
  confirmAction,
} from '../components/forms';
import { HisuSays, Mascot } from '../components/Mascot';
import { ScreenHeader, Segmented } from '../components/ui';
import { HISU_TAGLINE } from '../hisu';
import { feedback } from '../feedback';
import {
  daysAgoISO,
  daysAheadISO,
  formatDate,
  todayISO,
  udhaarRemaining,
  uid,
  useHisab,
  type PendingIncome,
  type UdhaarEntry,
} from '../store';
import { colors, formatINR } from '../theme';
import type { UpiPayRequest } from '../upi';
import { RequestUpiSheet } from './PayUpiScreen';

type Direction = 'theyOwe' | 'iOwe';
type Filter = 'all' | Direction;

const avatarTones = [
  { bg: colors.lavender, fg: colors.ink },
  { bg: colors.lime, fg: colors.ink },
  { bg: colors.blue, fg: '#FFFFFF' },
  { bg: colors.ink, fg: colors.lime },
] as const;

function toneFor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash += name.charCodeAt(i);
  return avatarTones[hash % avatarTones.length] as (typeof avatarTones)[number];
}

function paidOf(entry: UdhaarEntry): number {
  return entry.payments.reduce((sum, p) => sum + p.amount, 0);
}

function isOverdue(entry: UdhaarEntry): boolean {
  return !entry.settled && entry.date < daysAgoISO(14);
}

function reminderMessage(entry: UdhaarEntry): string {
  const remaining = formatINR(udhaarRemaining(entry));
  return entry.direction === 'theyOwe'
    ? `Hi ${entry.name}, gentle reminder about the ${remaining} pending. Please settle when convenient. Thank you!\n\n— via Hisab. ${HISU_TAGLINE}`
    : `Hi ${entry.name}, I owe you ${remaining}. I will settle it soon. Thank you for your patience!`;
}

async function openWhatsApp(phone: string | undefined, message: string) {
  feedback.select();
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  const url = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(
      'WhatsApp not available',
      'Install WhatsApp to send udhaar reminders.',
    );
  }
}

export function UdhaarScreen({
  onPayUpi,
}: {
  onNavigate?: (screen: string) => void;
  onPayUpi: (request: UpiPayRequest) => void;
}) {
  const {
    data,
    saveUdhaar,
    deleteUdhaar,
    addUdhaarPayment,
    settleUdhaar,
    savePendingIncome,
    deletePendingIncome,
    markPendingReceived,
  } = useHisab();

  const [filter, setFilter] = useState<Filter>('all');
  const [addDirection, setAddDirection] = useState<Direction>('theyOwe');
  const direction: Direction = filter === 'iOwe' ? 'iOwe' : 'theyOwe';

  // Add udhaar modal
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addUpiId, setAddUpiId] = useState('');
  const [addAmount, setAddAmount] = useState('');
  const [addNote, setAddNote] = useState('');
  const [addError, setAddError] = useState('');

  // Udhaar detail modal
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editUpiId, setEditUpiId] = useState('');
  const [request, setRequest] = useState<{ amount: number; note: string } | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editNote, setEditNote] = useState('');
  const [detailError, setDetailError] = useState('');

  // Pending income
  const [pendingAddOpen, setPendingAddOpen] = useState(false);
  const [pClient, setPClient] = useState('');
  const [pProject, setPProject] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pDue, setPDue] = useState(daysAheadISO(7));
  const [pendingError, setPendingError] = useState('');

  const [selectedPendingId, setSelectedPendingId] = useState<string | null>(null);
  const [receiveAccountId, setReceiveAccountId] = useState<string | null>(null);
  const [eClient, setEClient] = useState('');
  const [eProject, setEProject] = useState('');
  const [eAmount, setEAmount] = useState('');
  const [eDue, setEDue] = useState('');
  const [pendingDetailError, setPendingDetailError] = useState('');

  const entries = useMemo(
    () =>
      data.udhaar
        .filter((e) => filter === 'all' || e.direction === filter)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.udhaar, filter],
  );
  const openEntries = entries.filter((e) => !e.settled);
  const settledEntries = entries.filter((e) => e.settled);
  const totalRemaining = openEntries.reduce(
    (sum, e) => sum + udhaarRemaining(e),
    0,
  );
  const overdueCount = openEntries.filter(isOverdue).length;

  const selected = data.udhaar.find((e) => e.id === selectedId) ?? null;

  const pendingItems = useMemo(
    () => data.pendingIncome.filter((p) => !p.received),
    [data.pendingIncome],
  );
  const pendingTotal = pendingItems.reduce((sum, p) => sum + p.amount, 0);
  const selectedPending =
    data.pendingIncome.find((p) => p.id === selectedPendingId) ?? null;

  const defaultReceiveAccountId =
    data.accounts.find((a) => a.type === 'Bank')?.id ??
    data.accounts[0]?.id ??
    null;
  const chosenReceiveAccountId =
    data.accounts.find((a) => a.id === receiveAccountId)?.id ??
    defaultReceiveAccountId;

  const openDetail = (entry: UdhaarEntry) => {
    feedback.select();
    setSelectedId(entry.id);
    setPayAmount('');
    setEditName(entry.name);
    setEditPhone(entry.phone ?? '');
    setEditUpiId(entry.upiId ?? '');
    setEditAmount(String(entry.amount));
    setEditNote(entry.note ?? '');
    setDetailError('');
  };

  const submitAdd = () => {
    const amount = parseFloat(addAmount) || 0;
    if (!addName.trim()) {
      setAddError('Enter a name.');
      return;
    }
    if (amount <= 0) {
      setAddError('Enter an amount above ₹0.');
      return;
    }
    saveUdhaar({
      id: uid(),
      name: addName.trim(),
      phone: addPhone.trim() ? addPhone.trim() : undefined,
      upiId: addUpiId.trim() ? addUpiId.trim().toLowerCase() : undefined,
      amount,
      note: addNote.trim() ? addNote.trim() : undefined,
      direction: addDirection,
      date: todayISO(),
      payments: [],
      settled: false,
    });
    setAddName('');
    setAddPhone('');
    setAddUpiId('');
    setAddAmount('');
    setAddNote('');
    setAddError('');
    setAddOpen(false);
    feedback.success();
  };

  const submitPayment = () => {
    if (!selected) return;
    const amount = parseFloat(payAmount) || 0;
    if (amount <= 0) {
      setDetailError('Enter a payment amount above ₹0.');
      return;
    }
    addUdhaarPayment(selected.id, amount);
    setPayAmount('');
    setDetailError('');
    feedback.success();
  };

  const submitEdit = () => {
    if (!selected) return;
    const amount = parseFloat(editAmount) || 0;
    if (!editName.trim()) {
      setDetailError('Enter a name.');
      return;
    }
    if (amount <= 0) {
      setDetailError('Enter an amount above ₹0.');
      return;
    }
    saveUdhaar({
      ...selected,
      name: editName.trim(),
      phone: editPhone.trim() ? editPhone.trim() : undefined,
      upiId: editUpiId.trim() ? editUpiId.trim().toLowerCase() : undefined,
      amount,
      note: editNote.trim() ? editNote.trim() : undefined,
    });
    setDetailError('');
    feedback.success();
  };

  const settle = () => {
    if (!selected) return;
    settleUdhaar(selected.id);
    feedback.success();
    setSelectedId(null);
  };

  const removeEntry = () => {
    if (!selected) return;
    const entry = selected;
    confirmAction(
      'Delete this udhaar?',
      `The entry for ${entry.name} (${formatINR(entry.amount)}) will be removed.`,
      () => {
        deleteUdhaar(entry.id);
        feedback.success();
        setSelectedId(null);
      },
    );
  };

  const submitPendingAdd = () => {
    const amount = parseFloat(pAmount) || 0;
    if (!pClient.trim()) {
      setPendingError('Enter the client name.');
      return;
    }
    if (amount <= 0) {
      setPendingError('Enter an amount above ₹0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pDue)) {
      setPendingError('Enter the due date as yyyy-mm-dd.');
      return;
    }
    savePendingIncome({
      id: uid(),
      client: pClient.trim(),
      project: pProject.trim(),
      amount,
      dueDate: pDue,
      received: false,
    });
    setPClient('');
    setPProject('');
    setPAmount('');
    setPDue(daysAheadISO(7));
    setPendingError('');
    setPendingAddOpen(false);
    feedback.success();
  };

  const openPending = (item: PendingIncome) => {
    feedback.select();
    setSelectedPendingId(item.id);
    setReceiveAccountId(defaultReceiveAccountId);
    setEClient(item.client);
    setEProject(item.project ?? '');
    setEAmount(String(item.amount));
    setEDue(item.dueDate);
    setPendingDetailError('');
  };

  const submitPendingEdit = () => {
    if (!selectedPending) return;
    const amount = parseFloat(eAmount) || 0;
    if (!eClient.trim()) {
      setPendingDetailError('Enter the client name.');
      return;
    }
    if (amount <= 0) {
      setPendingDetailError('Enter an amount above ₹0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eDue)) {
      setPendingDetailError('Enter the due date as yyyy-mm-dd.');
      return;
    }
    savePendingIncome({
      ...selectedPending,
      client: eClient.trim(),
      project: eProject.trim(),
      amount,
      dueDate: eDue,
    });
    setPendingDetailError('');
    feedback.success();
  };

  const markReceived = () => {
    if (!selectedPending) return;
    if (!chosenReceiveAccountId) {
      setPendingDetailError('Add an account first to receive this income.');
      return;
    }
    markPendingReceived(selectedPending.id, chosenReceiveAccountId);
    feedback.success();
    setSelectedPendingId(null);
  };

  const removePending = () => {
    if (!selectedPending) return;
    const item = selectedPending;
    confirmAction(
      'Delete pending income?',
      `${item.client} · ${formatINR(item.amount)} will be removed.`,
      () => {
        deletePendingIncome(item.id);
        feedback.success();
        setSelectedPendingId(null);
      },
    );
  };

  const sendReminders = () => {
    const firstWithPhone = openEntries.find((e) => e.phone?.trim());
    if (firstWithPhone) {
      void openWhatsApp(firstWithPhone.phone, reminderMessage(firstWithPhone));
    } else {
      void openWhatsApp(
        undefined,
        direction === 'theyOwe'
          ? 'Hi, gentle reminder about the pending amount. Please settle when convenient. Thank you!'
          : 'Hi, I will settle the pending amount soon. Thank you for your patience!',
      );
    }
  };

  const renderEntry = (entry: UdhaarEntry, last: boolean) => {
    const tone = toneFor(entry.name);
    const paid = paidOf(entry);
    const remaining = udhaarRemaining(entry);
    const overdue = isOverdue(entry);
    const detailParts = [
      `${formatDate(entry.date)} • ${entry.direction === 'theyOwe' ? 'Lent' : 'Borrowed'}`,
      entry.note?.trim() ? entry.note.trim() : null,
      paid > 0 && !entry.settled
        ? `${formatINR(paid)} paid of ${formatINR(entry.amount)}`
        : null,
    ].filter(Boolean);
    return (
      <Pressable
        key={entry.id}
        style={[
          styles.row,
          last && styles.rowLast,
          entry.settled && styles.rowSettled,
        ]}
        onPress={() => openDetail(entry)}
      >
        <View style={[styles.avatar, { backgroundColor: tone.bg }]}>
          <Text style={[styles.avatarText, { color: tone.fg }]}>
            {entry.name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('') || '?'}
          </Text>
        </View>
        <View style={styles.rowMain}>
          <Text style={styles.rowName}>{entry.name}</Text>
          <Text style={styles.rowDetail} numberOfLines={2}>
            {detailParts.join(' · ')}
          </Text>
          {paid > 0 && !entry.settled ? (
            <View style={styles.progressWrap}>
              <ProgressBar
                percent={Math.min(100, (paid / entry.amount) * 100)}
                color={colors.green}
              />
            </View>
          ) : null}
        </View>
        <View style={styles.rowRight}>
          <Text
            style={[styles.rowAmount, entry.settled && styles.rowAmountSettled]}
          >
            {formatINR(entry.settled ? entry.amount : remaining)}
          </Text>
          {entry.settled ? (
            <Text style={styles.settledText}>Settled</Text>
          ) : overdue ? (
            <Text style={styles.overdueText}>Overdue</Text>
          ) : (
            <View style={[styles.tag, { backgroundColor: entry.direction === 'theyOwe' ? colors.paleLime : colors.paleBlue }]}>
              <Text style={[styles.tagText, { color: entry.direction === 'theyOwe' ? '#2E7D0E' : colors.blue }]}>
                {entry.direction === 'theyOwe' ? 'To Receive' : 'To Pay'}
              </Text>
            </View>
          )}
        </View>
        <Ionicons name="chevron-forward" size={15} color={colors.faint} />
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader
        title="Udhaar"
        right={
          <Pressable
            style={styles.circleBtn}
            accessibilityLabel="Add udhaar"
            onPress={() => {
              feedback.addOpen();
              setAddDirection(direction);
              setAddError('');
              setAddOpen(true);
            }}
          >
            <Ionicons name="ellipsis-horizontal" size={19} color={colors.ink} />
          </Pressable>
        }
      />
      <Segmented
        options={[
          { label: 'All', value: 'all' as Filter },
          { label: 'To Receive', value: 'theyOwe' as Filter },
          { label: 'To Pay', value: 'iOwe' as Filter },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {openEntries.length > 0 ? (
        <>
          <View style={styles.totalCard}>
            <Text style={styles.totalLabel}>
              {filter === 'all'
                ? 'Open udhaar'
                : filter === 'theyOwe'
                  ? 'Total to receive'
                  : 'Total to pay'}
            </Text>
            <Text style={styles.totalAmount}>{formatINR(totalRemaining)}</Text>
            <View style={styles.totalPill}>
              <Text style={styles.totalPillText}>
                {openEntries.length}{' '}
                {openEntries.length === 1 ? 'person' : 'people'}
                {overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
              </Text>
            </View>
          </View>
          <View style={styles.group}>
            {openEntries.map((entry, i) =>
              renderEntry(entry, i === openEntries.length - 1),
            )}
          </View>
        </>
      ) : (
        <View style={styles.emptyWrap}>
          <View style={styles.blob}>
            <View style={styles.blobMascot}>
              <Mascot size={150} expression="sleeping" />
            </View>
          </View>
          <Text style={styles.emptyTitle}>No udhaar yet</Text>
          <Text style={styles.emptySub}>
            When you lend or borrow, it will appear here.{'\n'}Hisu is resting
            till then.
          </Text>
          <Pressable
            style={styles.addUdhaarBtn}
            onPress={() => {
              feedback.addOpen();
              setAddDirection(direction);
              setAddError('');
              setAddOpen(true);
            }}
          >
            <Ionicons name="add" size={17} color="#FFFFFF" />
            <Text style={styles.addUdhaarText}>Add Udhaar</Text>
          </Pressable>
          <View style={styles.tipCard}>
            <View style={styles.tipIcon}>
              <Ionicons name="bulb-outline" size={17} color={colors.ink} />
            </View>
            <Text style={styles.tipText}>
              Tip: Add your first udhaar and never forget a{' '}
              <Text style={styles.tipAccent}>paisa</Text> again.
            </Text>
          </View>
        </View>
      )}

      {settledEntries.length > 0 ? (
        <>
          <SectionTitle title="Settled" />
          <View style={styles.group}>
            {settledEntries.map((entry, i) =>
              renderEntry(entry, i === settledEntries.length - 1),
            )}
          </View>
        </>
      ) : null}

      <SectionTitle
        title="Pending Client Income"
        actionLabel="+ Add"
        onAction={() => {
          setPendingError('');
          setPendingAddOpen(true);
        }}
      />
      <View style={styles.pendingCard}>
        <Text style={styles.pendingLabel}>Total unreceived</Text>
        <Text style={styles.pendingAmount}>{formatINR(pendingTotal)}</Text>
        <Text style={styles.pendingDetail}>
          {pendingItems.length}{' '}
          {pendingItems.length === 1 ? 'payment' : 'payments'} pending
        </Text>
      </View>
      {pendingItems.length > 0 ? (
        <View style={styles.group}>
          {pendingItems.map((item, i) => {
            const overdue = item.dueDate < todayISO();
            return (
              <Pressable
                key={item.id}
                style={[
                  styles.row,
                  i === pendingItems.length - 1 && styles.rowLast,
                ]}
                onPress={() => openPending(item)}
              >
                <View style={[styles.avatar, { backgroundColor: colors.lavender }]}>
                  <Ionicons name="briefcase-outline" size={15} color={colors.ink} />
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowName}>{item.client}</Text>
                  <Text
                    style={[styles.rowDetail, overdue && styles.overdueDetail]}
                    numberOfLines={2}
                  >
                    {item.project ? `${item.project} · ` : ''}Due{' '}
                    {formatDate(item.dueDate)}
                    {overdue ? ' · Overdue' : ''}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatINR(item.amount)}</Text>
                <Ionicons name="chevron-forward" size={15} color={colors.faint} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={styles.group}>
          <EmptyState
            mascot={false}
            icon="cash-outline"
            title="No pending client income"
            subtitle="Add money a client still has to pay you."
            actionLabel="Add pending income"
            onAction={() => {
              setPendingError('');
              setPendingAddOpen(true);
            }}
          />
        </View>
      )}
      <Pressable
        style={styles.addPendingBtn}
        onPress={() => {
          feedback.addOpen();
          setPendingError('');
          setPendingAddOpen(true);
        }}
      >
        <Ionicons name="add" size={15} color={colors.blue} />
        <Text style={styles.addPendingText}>Add pending income</Text>
      </Pressable>

      <Pressable style={styles.remindBtn} onPress={sendReminders}>
        <Ionicons name="logo-whatsapp" size={17} color={colors.lime} />
        <Text style={styles.remindText}>Send WhatsApp Reminders</Text>
      </Pressable>

      {/* Add udhaar */}
      <SheetModal
        visible={addOpen}
        title="Add Udhaar"
        onClose={() => setAddOpen(false)}
      >
        <Segmented
          options={[
            { label: 'They owe me', value: 'theyOwe' as Direction },
            { label: 'I owe', value: 'iOwe' as Direction },
          ]}
          value={addDirection}
          onChange={setAddDirection}
        />
        <Field
          label="Name"
          value={addName}
          onChangeText={setAddName}
          placeholder="e.g. Ramesh"
        />
        <Field
          label="Phone (optional, for WhatsApp)"
          value={addPhone}
          onChangeText={setAddPhone}
          placeholder="e.g. 98765 43210"
          keyboardType="phone-pad"
        />
        <Field
          label="UPI ID (optional, for Pay via UPI)"
          value={addUpiId}
          onChangeText={(t) => setAddUpiId(t.trim())}
          placeholder="name@okhdfcbank"
        />
        <Field
          label="Amount"
          value={addAmount}
          onChangeText={setAddAmount}
          placeholder="e.g. 2000"
          keyboardType="decimal-pad"
        />
        <Field
          label="Note (optional)"
          value={addNote}
          onChangeText={setAddNote}
          placeholder="e.g. Lent for shop stock"
        />
        {addError ? <Text style={styles.error}>{addError}</Text> : null}
        <PrimaryButton label="Add Udhaar" onPress={submitAdd} />
      </SheetModal>

      {/* Udhaar detail */}
      <SheetModal
        visible={Boolean(selected)}
        title={selected?.name ?? 'Udhaar'}
        onClose={() => setSelectedId(null)}
      >
        {selected ? (
          <>
            <View style={styles.summaryRow}>
              <View style={styles.summaryBox}>
                <Text style={styles.summaryLabel}>Total</Text>
                <Text style={styles.summaryValue}>
                  {formatINR(selected.amount)}
                </Text>
              </View>
              <View style={styles.summaryBox}>
                <Text style={styles.summaryLabel}>Paid</Text>
                <Text style={styles.summaryValue}>
                  {formatINR(paidOf(selected))}
                </Text>
              </View>
              <View style={[styles.summaryBox, styles.summaryBoxInk]}>
                <Text style={[styles.summaryLabel, styles.summaryLabelInk]}>
                  Remaining
                </Text>
                <Text style={[styles.summaryValue, styles.summaryValueInk]}>
                  {formatINR(udhaarRemaining(selected))}
                </Text>
              </View>
            </View>
            <Text style={styles.detailMeta}>
              {selected.direction === 'theyOwe' ? 'They owe me' : 'I owe'} ·
              Since {formatDate(selected.date)}
              {selected.note ? ` · ${selected.note}` : ''}
              {selected.settled ? ' · Settled' : ''}
            </Text>
            {paidOf(selected) > 0 ? (
              <ProgressBar
                percent={Math.min(
                  100,
                  (paidOf(selected) / selected.amount) * 100,
                )}
                color={colors.green}
              />
            ) : null}

            <Text style={styles.modalLabel}>Payment history</Text>
            {selected.payments.length > 0 ? (
              <View style={styles.historyGroup}>
                {selected.payments.map((payment, i, arr) => (
                  <View
                    key={payment.id}
                    style={[
                      styles.historyRow,
                      i === arr.length - 1 && styles.rowLast,
                    ]}
                  >
                    <Text style={styles.historyDate}>
                      {formatDate(payment.date)}
                      {payment.note ? ` · ${payment.note}` : ''}
                    </Text>
                    <Text style={styles.historyAmount}>
                      {formatINR(payment.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.emptyText}>No payments yet.</Text>
            )}

            {!selected.settled ? (
              <>
                <Text style={styles.modalLabel}>Add partial payment</Text>
                <Field
                  label="Payment amount"
                  value={payAmount}
                  onChangeText={setPayAmount}
                  placeholder={`Remaining ${formatINR(udhaarRemaining(selected))}`}
                  keyboardType="decimal-pad"
                />
                <PrimaryButton label="Add Payment" onPress={submitPayment} />

                {selected.direction === 'iOwe' ? (
                  <Pressable
                    style={styles.payUpiBtn}
                    onPress={() => {
                      setSelectedId(null);
                      onPayUpi({
                        udhaarId: selected.id,
                        upiId: selected.upiId,
                        payeeName: selected.name,
                        amount: udhaarRemaining(selected),
                        note: `Udhaar repayment to ${selected.name}`,
                      });
                    }}
                  >
                    <Ionicons name="qr-code-outline" size={16} color={colors.ink} />
                    <Text style={styles.payUpiText}>
                      Pay {formatINR(udhaarRemaining(selected))} via UPI
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    style={styles.payUpiBtn}
                    onPress={() =>
                      setRequest({
                        amount: udhaarRemaining(selected),
                        note: `Udhaar repayment from ${selected.name}`,
                      })
                    }
                  >
                    <Ionicons name="qr-code-outline" size={16} color={colors.ink} />
                    <Text style={styles.payUpiText}>Request via UPI</Text>
                  </Pressable>
                )}
                {selected.direction === 'theyOwe' ? (
                  <View style={styles.hisuRow}>
                    <HisuSays
                      expression={isOverdue(selected) ? 'worried' : 'happy'}
                      line={
                        isOverdue(selected)
                          ? 'This one is ageing. Hisu winks, you tap.'
                          : 'Hisu winks, you tap. Reminder ready.'
                      }
                    />
                  </View>
                ) : null}
                <Pressable
                  style={styles.whatsappBtn}
                  onPress={() =>
                    void openWhatsApp(selected.phone, reminderMessage(selected))
                  }
                >
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text style={styles.whatsappText}>WhatsApp reminder</Text>
                </Pressable>
                <Pressable style={styles.settleBtn} onPress={settle}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={colors.ink}
                  />
                  <Text style={styles.settleText}>Settle in full</Text>
                </Pressable>

                <Text style={styles.modalLabel}>Edit</Text>
                <Field label="Name" value={editName} onChangeText={setEditName} />
                <Field
                  label="Phone (optional)"
                  value={editPhone}
                  onChangeText={setEditPhone}
                  keyboardType="phone-pad"
                />
                <Field
                  label="UPI ID (optional)"
                  value={editUpiId}
                  onChangeText={(t) => setEditUpiId(t.trim())}
                  placeholder="name@okhdfcbank"
                />
                <Field
                  label="Amount"
                  value={editAmount}
                  onChangeText={setEditAmount}
                  keyboardType="decimal-pad"
                />
                <Field label="Note" value={editNote} onChangeText={setEditNote} />
                <PrimaryButton label="Save Changes" onPress={submitEdit} />
              </>
            ) : null}

            {detailError ? <Text style={styles.error}>{detailError}</Text> : null}
            <Pressable style={styles.deleteBtn} onPress={removeEntry}>
              <Ionicons name="trash-outline" size={15} color={colors.red} />
              <Text style={styles.deleteText}>Delete entry</Text>
            </Pressable>
          </>
        ) : null}
      </SheetModal>

      {/* Add pending income */}
      <SheetModal
        visible={pendingAddOpen}
        title="Pending Client Income"
        onClose={() => setPendingAddOpen(false)}
      >
        <Field
          label="Client"
          value={pClient}
          onChangeText={setPClient}
          placeholder="e.g. AIIE"
        />
        <Field
          label="Project"
          value={pProject}
          onChangeText={setPProject}
          placeholder="e.g. College ERP"
        />
        <Field
          label="Amount"
          value={pAmount}
          onChangeText={setPAmount}
          placeholder="e.g. 15000"
          keyboardType="decimal-pad"
        />
        <Field
          label="Due date (yyyy-mm-dd)"
          value={pDue}
          onChangeText={setPDue}
          placeholder="2026-12-20"
          keyboardType="numbers-and-punctuation"
        />
        {pendingError ? <Text style={styles.error}>{pendingError}</Text> : null}
        <PrimaryButton label="Add Pending Income" onPress={submitPendingAdd} />
      </SheetModal>

      {/* Pending income detail */}
      <SheetModal
        visible={Boolean(selectedPending)}
        title={selectedPending?.client ?? 'Pending income'}
        onClose={() => setSelectedPendingId(null)}
      >
        {selectedPending ? (
          <>
            <Text style={styles.pendingBigAmount}>
              {formatINR(selectedPending.amount)}
            </Text>
            <Text
              style={[
                styles.detailMeta,
                selectedPending.dueDate < todayISO() && styles.overdueDetail,
              ]}
            >
              {selectedPending.project ? `${selectedPending.project} · ` : ''}
              Due {formatDate(selectedPending.dueDate)}
              {selectedPending.dueDate < todayISO() ? ' · Overdue' : ''}
            </Text>

            <Text style={styles.modalLabel}>Receive into account</Text>
            <View style={styles.chips}>
              {data.accounts.map((account) => {
                const isSelected = account.id === chosenReceiveAccountId;
                return (
                  <Pressable
                    key={account.id}
                    style={[styles.chip, isSelected && styles.chipOn]}
                    onPress={() => {
                      feedback.select();
                      setReceiveAccountId(account.id);
                    }}
                  >
                    <Text
                      style={[styles.chipText, isSelected && styles.chipTextOn]}
                    >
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
            </View>
            <PrimaryButton label="Mark Received" onPress={markReceived} />
            <Pressable
              style={styles.payUpiBtn}
              onPress={() =>
                setRequest({
                  amount: selectedPending.amount,
                  note: selectedPending.project
                    ? `${selectedPending.client} · ${selectedPending.project}`
                    : selectedPending.client,
                })
              }
            >
              <Ionicons name="qr-code-outline" size={16} color={colors.ink} />
              <Text style={styles.payUpiText}>Request via UPI</Text>
            </Pressable>

            <Text style={styles.modalLabel}>Edit</Text>
            <Field label="Client" value={eClient} onChangeText={setEClient} />
            <Field label="Project" value={eProject} onChangeText={setEProject} />
            <Field
              label="Amount"
              value={eAmount}
              onChangeText={setEAmount}
              keyboardType="decimal-pad"
            />
            <Field
              label="Due date (yyyy-mm-dd)"
              value={eDue}
              onChangeText={setEDue}
              keyboardType="numbers-and-punctuation"
            />
            <PrimaryButton label="Save Changes" onPress={submitPendingEdit} />
            {pendingDetailError ? (
              <Text style={styles.error}>{pendingDetailError}</Text>
            ) : null}
            <Pressable style={styles.deleteBtn} onPress={removePending}>
              <Ionicons name="trash-outline" size={15} color={colors.red} />
              <Text style={styles.deleteText}>Delete pending income</Text>
            </Pressable>
          </>
        ) : null}
      </SheetModal>

      <RequestUpiSheet
        visible={request !== null}
        amount={request?.amount ?? 0}
        note={request?.note ?? ''}
        onClose={() => setRequest(null)}
        onSetOwnUpiId={() => undefined}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 6 },
  blob: {
    width: 248, height: 248, borderRadius: 124,
    backgroundColor: colors.paleLavender,
    alignItems: 'center', justifyContent: 'center',
  },
  blobMascot: { transform: [{ rotate: '-6deg' }] },
  emptyTitle: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5, color: colors.text, marginTop: 20 },
  emptySub: { fontSize: 13, fontWeight: '500', color: colors.muted, textAlign: 'center', lineHeight: 19, marginTop: 7 },
  addUdhaarBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    alignSelf: 'stretch', backgroundColor: colors.ink, borderRadius: 999,
    paddingVertical: 15, marginTop: 20,
  },
  addUdhaarText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  tipCard: {
    flexDirection: 'row', alignItems: 'center', gap: 11, alignSelf: 'stretch',
    backgroundColor: colors.paleLavender, borderRadius: 18, padding: 14, marginTop: 14,
  },
  tipIcon: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
  },
  tipText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.text, lineHeight: 17 },
  tipAccent: { color: colors.blue, fontWeight: '800' },
  tag: { borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  tagText: { fontSize: 10, fontWeight: '800' },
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
    borderRadius: 26,
    padding: 18,
    marginBottom: 11,
  },
  totalLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.62)',
  },
  totalAmount: {
    fontSize: 32,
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
    borderRadius: 24,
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
  rowSettled: { opacity: 0.55 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '800', fontSize: 13 },
  rowMain: { flex: 1 },
  rowName: { fontSize: 13, fontWeight: '700', color: colors.text },
  rowDetail: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.muted,
    marginTop: 2,
  },
  progressWrap: { marginTop: 7 },
  rowRight: { alignItems: 'flex-end' },
  rowAmount: { fontSize: 13, fontWeight: '800', color: colors.text },
  rowAmountSettled: { textDecorationLine: 'line-through', color: colors.muted },
  settledText: { fontSize: 10, fontWeight: '800', color: colors.muted, marginTop: 2 },
  overdueText: { fontSize: 10, fontWeight: '800', color: colors.red, marginTop: 2 },
  overdueDetail: { color: colors.red, fontWeight: '700' },
  pendingCard: {
    backgroundColor: colors.lavender,
    borderRadius: 24,
    padding: 16,
    marginBottom: 11,
  },
  pendingLabel: { fontSize: 11, fontWeight: '700', color: '#4B4A54' },
  pendingAmount: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
    marginTop: 5,
  },
  pendingDetail: { fontSize: 11, fontWeight: '600', color: '#4B4A54', marginTop: 2 },
  addPendingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(55,96,249,0.35)',
    borderRadius: 18,
    paddingVertical: 13,
    marginBottom: 11,
  },
  addPendingText: { fontSize: 13, fontWeight: '800', color: colors.blue },
  remindBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.ink,
    borderRadius: 18,
    paddingVertical: 15,
  },
  remindText: { color: colors.lime, fontSize: 14, fontWeight: '800' },
  summaryRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  summaryBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 12,
  },
  summaryBoxInk: { backgroundColor: colors.ink, borderColor: colors.ink },
  summaryLabel: { fontSize: 10, fontWeight: '800', color: colors.muted },
  summaryLabelInk: { color: 'rgba(255,255,255,0.65)' },
  summaryValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
    marginTop: 4,
  },
  summaryValueInk: { color: colors.lime },
  detailMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
    marginBottom: 10,
  },
  modalLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 16,
    marginBottom: 8,
  },
  historyGroup: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    overflow: 'hidden',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(23,22,27,0.07)',
  },
  historyDate: { fontSize: 12, fontWeight: '600', color: colors.muted },
  historyAmount: { fontSize: 12, fontWeight: '800', color: colors.text },
  emptyText: { fontSize: 12, fontWeight: '600', color: colors.muted },
  payUpiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.lime,
    borderRadius: 16,
    paddingVertical: 14,
    marginTop: 12,
  },
  payUpiText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  hisuRow: { marginTop: 14 },
  whatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1FA855',
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 10,
  },
  whatsappText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.lime,
    borderRadius: 18,
    paddingVertical: 14,
    marginTop: 10,
  },
  settleText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  pendingBigAmount: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -1,
    color: colors.text,
    marginBottom: 4,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  chip: {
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
  error: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.red,
    marginVertical: 10,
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
    marginTop: 14,
  },
  deleteText: { fontSize: 13, fontWeight: '800', color: colors.red },
});
