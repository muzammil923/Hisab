import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Field, PrimaryButton, SectionTitle, SheetModal } from '../components/forms';
import { Mascot } from '../components/Mascot';
import { PaymentSuccess, type SuccessInfo } from '../components/PaymentSuccess';
import { ScreenHeader } from '../components/ui';
import { feedback } from '../feedback';
import { useHisab } from '../store';
import { colors, formatINR } from '../theme';
import { buildUpiUrl, isValidUpiId, parseUpiPayload, type UpiPayRequest } from '../upi';

/**
 * Pay via UPI (Level 1 — UPI Intent).
 * Builds a upi://pay link and opens the user's UPI app prefilled;
 * the PIN is entered only there. UPI intent has no reliable success
 * callback, so Hisab asks the user to confirm before logging anything.
 */
export function PayUpiScreen({
  request,
  onBack,
  onDone,
}: {
  request: UpiPayRequest;
  onBack: () => void;
  onDone: () => void;
}) {
  const {
    data,
    recordUpiPayment,
    recordUdhaarUpiPayment,
    recordBillUpiPayment,
  } = useHisab();

  const [upiId, setUpiId] = useState(request.upiId ?? '');
  const [payeeName, setPayeeName] = useState(request.payeeName ?? '');
  const [amountText, setAmountText] = useState(
    request.amount ? String(request.amount) : '',
  );
  const [note, setNote] = useState(request.note ?? '');
  // No account picker: pay from the last-used account silently
  // (else UPI, else Bank, else first). Cash is skipped unless it is
  // the only account, since a UPI payment never leaves the cash wallet.
  const [accountId] = useState<string>(
    request.accountId ??
      data.accounts.find(
        (a) => a.id === data.settings.lastAccountId && a.type !== 'Cash',
      )?.id ??
      data.accounts.find((a) => a.type === 'UPI')?.id ??
      data.accounts.find((a) => a.type === 'Bank')?.id ??
      data.accounts.find((a) => a.type !== 'Cash')?.id ??
      data.accounts[0]?.id ??
      '',
  );
  const [categoryId, setCategoryId] = useState<string>(
    request.categoryId ?? 'other',
  );
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const [success, setSuccess] = useState<SuccessInfo | null>(null);

  const amount = Number(amountText.replace(/,/g, ''));
  const validId = isValidUpiId(upiId);
  const validAmount = Number.isFinite(amount) && amount > 0;
  const canPay = validId && validAmount && !!accountId;

  const upiUrl = useMemo(
    () =>
      validId
        ? buildUpiUrl({
            upiId,
            payeeName,
            amount: validAmount ? amount : undefined,
            note,
          })
        : '',
    [validId, upiId, payeeName, validAmount, amount, note],
  );

  const expenseCategories = data.categories.filter(
    (c) => c.kind === 'expense' || c.kind === 'both',
  );

  const onUpiIdChange = (text: string) => {
    // Pasting a full UPI QR payload fills every field it carries.
    const parsed = parseUpiPayload(text);
    if (parsed && text.trim().toLowerCase().startsWith('upi://')) {
      setUpiId(parsed.upiId);
      if (parsed.payeeName) setPayeeName(parsed.payeeName);
      if (parsed.amount) setAmountText(String(parsed.amount));
      if (parsed.note) setNote(parsed.note);
      feedback.select();
      return;
    }
    setUpiId(text.trim());
  };

  const openUpiApp = async () => {
    if (!canPay) return;
    feedback.addOpen();
    setOpenFailed(false);
    try {
      await Linking.openURL(upiUrl);
    } catch {
      // No UPI app handled the link (common on desktop web preview).
      setOpenFailed(true);
    }
    // Either way, ask the user — intent gives no success callback.
    setConfirming(true);
  };

  const copyLink = async () => {
    if (!upiUrl) return;
    await Clipboard.setStringAsync(upiUrl).catch(() => undefined);
    feedback.select();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const confirmPaid = () => {
    if (request.udhaarId) {
      recordUdhaarUpiPayment(request.udhaarId, amount, accountId, upiId);
    } else if (request.billId) {
      recordBillUpiPayment(request.billId, accountId);
    } else {
      recordUpiPayment({
        upiId,
        payeeName,
        amount,
        categoryId,
        accountId,
        note,
      });
    }
    feedback.success();
    setConfirming(false);
    const now = new Date();
    const ref = `HSB${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    const to = payeeName.trim() || upiId;
    const dateText = now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) +
      ', ' + now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    setSuccess({
      title: 'Payment Successful',
      subtitle: 'Your payment has been sent.',
      amountLabel: 'Amount Sent',
      amount,
      pill: 'Paid',
      rows: [
        { icon: 'person-outline', label: 'To', value: to },
        ...(note.trim() ? [{ icon: 'document-text-outline', label: 'Note', value: note.trim() }] : []),
        { icon: 'calendar-outline', label: 'Date', value: dateText },
        { icon: 'receipt-outline', label: 'Hisab ref', value: ref },
      ],
      shareText: `Paid ${formatINR(amount)} to ${to}${note.trim() ? ` for ${note.trim()}` : ''} on ${dateText}. Hisab ref ${ref}. Hisu keeps your hisab.`,
    });
  };

  if (success) {
    return <PaymentSuccess info={success} onDone={onDone} />;
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader
        title="Pay via UPI"
        subtitle="Opens your UPI app, amount pre-filled"
        right={
          <Pressable
            style={styles.backBtn}
            onPress={() => {
              feedback.select();
              onBack();
            }}
            accessibilityLabel="Back"
          >
            <Ionicons name="chevron-back" size={19} color={colors.ink} />
          </Pressable>
        }
      />

      <View style={styles.safety}>
        <Mascot size={38} />
        <Text style={styles.safetyText}>
          Hisu says: PIN only in your UPI app. Hisab never asks for it.
        </Text>
      </View>

      <Field
        label="Payee UPI ID"
        value={upiId}
        onChangeText={onUpiIdChange}
        placeholder="name@okhdfcbank"
      />
      {upiId.length > 0 && !validId ? (
        <Text style={styles.error}>
          Enter a valid UPI ID like name@okhdfcbank. You can also paste a
          UPI QR code's text here.
        </Text>
      ) : null}
      <Field
        label="Payee name (optional)"
        value={payeeName}
        onChangeText={setPayeeName}
        placeholder="Who are you paying?"
      />
      <Field
        label="Amount (₹)"
        value={amountText}
        onChangeText={(t) => setAmountText(t.replace(/[^0-9.]/g, ''))}
        placeholder="0"
        keyboardType="decimal-pad"
      />
      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="What is this payment for?"
      />

      {!request.udhaarId && !request.billId ? (
        <>
          <Text style={styles.label}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollRow}
            style={styles.rowScroll}
          >
            {expenseCategories.map((category) => {
              const selected = category.id === categoryId;
              return (
                <Pressable
                  key={category.id}
                  style={[styles.chip, selected && styles.chipOn]}
                  onPress={() => {
                    feedback.select();
                    setCategoryId(category.id);
                  }}
                >
                  <Text
                    style={[styles.chipText, selected && styles.chipTextOn]}
                  >
                    {category.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      <PrimaryButton
        label={
          validAmount ? `Pay ${formatINR(amount)} via UPI` : 'Pay via UPI'
        }
        disabled={!canPay}
        onPress={() => void openUpiApp()}
      />
      {openFailed ? (
        <Text style={styles.hint}>
          No UPI app opened on this device. Scan the QR below with GPay,
          PhonePe or Paytm, or copy the payment link.
        </Text>
      ) : null}

      {validId ? (
        <View style={styles.qrCard}>
          <QRCode value={upiUrl} size={176} color={colors.ink} backgroundColor="#FFFFFF" />
          <Text style={styles.qrCaption}>
            Scan with any UPI app
            {validAmount ? ` · ${formatINR(amount)}` : ''} · {upiId.toLowerCase()}
          </Text>
          <Pressable style={styles.copyBtn} onPress={() => void copyLink()}>
            <Ionicons
              name={copied ? 'checkmark' : 'copy-outline'}
              size={16}
              color={colors.ink}
            />
            <Text style={styles.copyText}>
              {copied ? 'Link copied' : 'Copy payment link'}
            </Text>
          </Pressable>
          <Text style={styles.linkText} numberOfLines={2}>
            {upiUrl}
          </Text>
        </View>
      ) : null}

      {data.recentPayees.length > 0 ? (
        <>
          <SectionTitle title="Recent payees" />
          <View style={styles.card}>
            {data.recentPayees.map((payee, i) => (
              <Pressable
                key={payee.upiId}
                style={[
                  styles.payeeRow,
                  i < data.recentPayees.length - 1 && styles.rowBorder,
                ]}
                onPress={() => {
                  feedback.select();
                  setUpiId(payee.upiId);
                  if (payee.name) setPayeeName(payee.name);
                  if (payee.lastAmount) {
                    setAmountText(String(payee.lastAmount));
                  }
                }}
              >
                <View style={styles.payeeAvatar}>
                  <Text style={styles.payeeInitial}>
                    {(payee.name ?? payee.upiId).charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.payeeMain}>
                  <Text style={styles.payeeName}>
                    {payee.name ?? payee.upiId}
                  </Text>
                  <Text style={styles.payeeSub}>{payee.upiId}</Text>
                </View>
                {payee.lastAmount ? (
                  <Text style={styles.payeeAmount}>
                    {formatINR(payee.lastAmount)}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.footnote}>
        Camera QR scanning arrives with the native build. For now, paste a
        UPI ID or QR text above, or show the QR to be scanned.
      </Text>

      <SheetModal
        visible={confirming}
        title="Payment completed?"
        onClose={() => setConfirming(false)}
      >
        <Text style={styles.confirmText}>
          Did the {validAmount ? formatINR(amount) : ''} payment to{' '}
          {payeeName.trim() || upiId.toLowerCase()} go through in your UPI
          app? Hisab cannot check this automatically, so nothing is logged
          until you confirm.
        </Text>
        <PrimaryButton label="Yes, payment done" onPress={confirmPaid} />
        <Pressable
          style={styles.noBtn}
          onPress={() => {
            feedback.select();
            setConfirming(false);
          }}
        >
          <Text style={styles.noText}>No, not paid — keep editing</Text>
        </Pressable>
      </SheetModal>
    </ScrollView>
  );
}

/**
 * Request money via UPI: shows a collect-style upi://pay link + QR for
 * the user's own UPI ID, shareable to the person who owes them.
 */
export function RequestUpiSheet({
  visible,
  amount,
  note,
  onClose,
  onSetOwnUpiId,
}: {
  visible: boolean;
  amount: number;
  note: string;
  onClose: () => void;
  onSetOwnUpiId: () => void;
}) {
  const { data, updateSettings } = useHisab();
  const ownUpiId = data.settings.ownUpiId ?? '';
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const validOwn = isValidUpiId(ownUpiId);
  const url = validOwn
    ? buildUpiUrl({
        upiId: ownUpiId,
        payeeName: data.settings.name,
        amount,
        note,
      })
    : '';

  const share = async () => {
    if (!url) return;
    feedback.select();
    const message = `Please pay ${formatINR(amount)} via UPI: ${url}`;
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(message).catch(() => undefined);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      return;
    }
    await Share.share({ message }).catch(() => undefined);
  };

  return (
    <SheetModal visible={visible} title="Request via UPI" onClose={onClose}>
      {validOwn ? (
        <View style={styles.requestBody}>
          <QRCode value={url} size={176} color={colors.ink} backgroundColor="#FFFFFF" />
          <Text style={styles.qrCaption}>
            {formatINR(amount)} to {ownUpiId}
          </Text>
          <Text style={styles.confirmText}>
            Share this link or QR. The payer approves with their PIN in
            their own UPI app — Hisab never asks for any PIN.
          </Text>
          <PrimaryButton
            label={copied ? 'Request copied' : 'Share payment request'}
            onPress={() => void share()}
          />
          <Pressable
            style={styles.copyBtn}
            onPress={() => {
              void Clipboard.setStringAsync(url).catch(() => undefined);
              feedback.select();
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            <Ionicons name="copy-outline" size={16} color={colors.ink} />
            <Text style={styles.copyText}>Copy link</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <Text style={styles.confirmText}>
            Add your own UPI ID first, so people can pay you directly.
          </Text>
          <Field
            label="Your UPI ID"
            value={draft}
            onChangeText={(t) => setDraft(t.trim())}
            placeholder="yourname@okhdfcbank"
          />
          <PrimaryButton
            label="Save my UPI ID"
            disabled={!isValidUpiId(draft)}
            onPress={() => {
              updateSettings({ ownUpiId: draft.toLowerCase() });
              feedback.success();
              onSetOwnUpiId();
            }}
          />
        </View>
      )}
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 32 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safety: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    borderRadius: 18,
    padding: 14,
    marginBottom: 16,
  },
  safetyText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: '#FFFFFF',
  },
  error: { fontSize: 12, fontWeight: '600', color: colors.red, marginTop: -8, marginBottom: 12 },
  hint: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 10, lineHeight: 17 },
  label: { fontSize: 12, fontWeight: '700', color: colors.muted, marginBottom: 8 },
  rowScroll: { marginBottom: 16, marginHorizontal: -16 },
  scrollRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingRight: 40,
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
  qrCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 20,
    marginTop: 18,
  },
  qrCaption: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginTop: 14,
    textAlign: 'center',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.lavender,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 14,
  },
  copyText: { fontSize: 13, fontWeight: '800', color: colors.ink },
  linkText: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.faint,
    marginTop: 12,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    overflow: 'hidden',
  },
  payeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  payeeAvatar: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: colors.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payeeInitial: { fontSize: 15, fontWeight: '800', color: colors.ink },
  payeeMain: { flex: 1 },
  payeeName: { fontSize: 15, fontWeight: '700', color: colors.text },
  payeeSub: { fontSize: 12, fontWeight: '500', color: colors.muted, marginTop: 1 },
  payeeAmount: { fontSize: 14, fontWeight: '800', color: colors.text },
  footnote: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.faint,
    lineHeight: 17,
    marginTop: 18,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.muted,
    lineHeight: 20,
    marginBottom: 16,
  },
  noBtn: { alignItems: 'center', paddingVertical: 14 },
  noText: { fontSize: 14, fontWeight: '700', color: colors.muted },
  requestBody: { alignItems: 'stretch' },
});
