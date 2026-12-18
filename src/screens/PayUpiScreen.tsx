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
import { QrScanner } from '../components/QrScanner';
import { ScreenHeader } from '../components/ui';
import { feedback } from '../feedback';
import { useHisab } from '../store';
import { colors, formatINR } from '../theme';
import {
  buildUpiAppUrls,
  buildUpiUrl,
  isValidUpiId,
  orderedUpiApps,
  parseUpiPayload,
  type UpiApp,
  type UpiPayRequest,
} from '../upi';

/**
 * Scan & Pay (Level 1 — UPI Intent). Scanner is the hero feature
 * (Muzammil, 18 Dec 2026): scan a QR and the amount page opens by
 * itself — payee, big amount, keypad — then Pay opens the "Pay with"
 * app picker and redirects to the chosen app. Manual "Pay to UPI ID"
 * is a micro feature, a small link only. PIN is entered only in the
 * chosen UPI app; intent has no success callback, so Hisab asks the
 * user to confirm before logging anything.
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
    updateSettings,
  } = useHisab();

  const [upiId, setUpiId] = useState(request.upiId ?? '');
  const [payeeName, setPayeeName] = useState(request.payeeName ?? '');
  const [amountText, setAmountText] = useState(
    request.amount ? String(request.amount) : '0',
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
  const [pickingApp, setPickingApp] = useState(false);
  const [chosenApp, setChosenApp] = useState<UpiApp | null>(null);
  const [pickerError, setPickerError] = useState('');
  const [copied, setCopied] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const [success, setSuccess] = useState<SuccessInfo | null>(null);
  const [scanning, setScanning] = useState(!!request.autoScan);
  // Original scanned/pasted QR payload, preserved verbatim so merchant
  // verification params (mc/tr/mode/sign) survive into the payment app.
  // Rebuilding the link from parsed fields strips them and UPI apps
  // decline. Cleared if the user manually changes the payee.
  const [rawPayload, setRawPayload] = useState<string | undefined>(undefined);
  // Scan-first flow: a known payee (scan, udhaar, bill, recent) goes
  // straight to the amount page. Only the micro manual entry starts
  // on the UPI ID form.
  const [stage, setStage] = useState<'amount' | 'manual'>(
    request.upiId || request.udhaarId || request.billId || request.autoScan
      ? 'amount'
      : 'manual',
  );
  // Where cancelling the scanner returns to.
  const [scanReturn, setScanReturn] = useState<'amount' | 'manual' | 'exit'>(
    request.autoScan ? 'exit' : 'manual',
  );
  // Amount arrived prefilled (QR/request) and untouched: the first
  // keypad digit replaces it instead of appending to it.
  const [amountFresh, setAmountFresh] = useState(!!request.amount);

  const amount = Number(amountText.replace(/,/g, ''));
  const validId = isValidUpiId(upiId);
  const validAmount = Number.isFinite(amount) && amount > 0;
  const canPay = validId && validAmount && !!accountId;
  // UPI apps decline payments to your own UPI ID for security
  // (Muzammil hit this testing ₹1 to himself in PhonePe).
  const ownUpiId = (data.settings.ownUpiId ?? '').trim().toLowerCase();
  const payingSelf =
    validId && ownUpiId.length > 0 && upiId.trim().toLowerCase() === ownUpiId;

  const upiUrl = useMemo(
    () =>
      validId
        ? buildUpiUrl({
            upiId,
            payeeName,
            amount: validAmount ? amount : undefined,
            note,
            rawPayload,
          })
        : '',
    [validId, upiId, payeeName, validAmount, amount, note, rawPayload],
  );

  const expenseCategories = data.categories.filter(
    (c) => c.kind === 'expense' || c.kind === 'both',
  );

  const initials = (payeeName.trim() || upiId)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

  // In-app keypad: amount page is ready the instant a scan lands —
  // no native keyboard popping, no zoom, same feel as Add screen.
  const pressKey = (key: string) => {
    feedback.keypad();
    setAmountText((prev) => {
      if (key === 'back') {
        setAmountFresh(false);
        return prev.length > 1 ? prev.slice(0, -1) : '0';
      }
      if (amountFresh) {
        setAmountFresh(false);
        return key === '.' ? '0.' : key;
      }
      if (key === '.') return prev.includes('.') ? prev : prev + '.';
      if (prev === '0') return key;
      if (prev.replace('.', '').length >= 9) return prev;
      const decimals = prev.split('.')[1];
      if (decimals !== undefined && decimals.length >= 2) return prev;
      return prev + key;
    });
  };

  const openScanner = (from: 'amount' | 'manual') => {
    feedback.addOpen();
    setScanReturn(from);
    setScanning(true);
  };

  const closeScanner = () => {
    setScanning(false);
    if (scanReturn === 'exit' && !validId) {
      onBack();
      return;
    }
    setStage(scanReturn === 'manual' ? 'manual' : 'amount');
  };

  const onUpiIdChange = (text: string) => {
    // Pasting a full UPI QR payload fills every field and jumps
    // straight to the amount page, same as scanning it.
    const parsed = parseUpiPayload(text);
    if (parsed && text.trim().toLowerCase().startsWith('upi://')) {
      setRawPayload(parsed.rawPayload);
      setUpiId(parsed.upiId);
      if (parsed.payeeName) setPayeeName(parsed.payeeName);
      setAmountText(parsed.amount ? String(parsed.amount) : '0');
      setAmountFresh(!!parsed.amount);
      if (parsed.note) setNote(parsed.note);
      feedback.select();
      setStage('amount');
      return;
    }
    // Manual payee edit: the scanned payload no longer matches.
    setRawPayload(undefined);
    setUpiId(text.trim());
  };

  // Scan success -> amount page automatically, nothing in between.
  const onScanned = (raw: string) => {
    const parsed = parseUpiPayload(raw);
    setScanning(false);
    if (!parsed) return;
    setRawPayload(parsed.rawPayload);
    setUpiId(parsed.upiId);
    setPayeeName(parsed.payeeName ?? '');
    setAmountText(parsed.amount ? String(parsed.amount) : '0');
    setAmountFresh(!!parsed.amount);
    if (parsed.note) setNote(parsed.note);
    setStage('amount');
  };

  // Tapping Pay ALWAYS shows the app picker — never a silent redirect
  // to the phone's default UPI app (e.g. WhatsApp).
  const openAppPicker = () => {
    if (!canPay) return;
    feedback.addOpen();
    setOpenFailed(false);
    setPickerError('');
    setPickingApp(true);
  };

  const payWithApp = async (app: UpiApp) => {
    feedback.select();
    setChosenApp(app);
    setPickerError('');
    // Remember for next time (shown first, "Last used") — the picker
    // still appears on every payment.
    updateSettings({ lastUpiApp: app.id });

    const urls = buildUpiAppUrls(app, {
      upiId,
      payeeName,
      amount,
      note,
      rawPayload,
    });
    // Final fallback: the generic link, unless that is what we tried.
    if (app.id !== 'other') urls.push(upiUrl);

    for (const url of urls) {
      try {
        if (Platform.OS !== 'web') {
          const canOpen = await Linking.canOpenURL(url).catch(() => false);
          if (!canOpen) continue;
        }
        await Linking.openURL(url);
        setPickingApp(false);
        // Intent gives no success callback — ask on return.
        setConfirming(true);
        return;
      } catch {
        // App not installed / scheme unhandled: try the next prefix,
        // then the generic link.
      }
    }
    // Nothing opened: stay in the picker with an honest message and
    // working alternatives (another app, copy link).
    setPickerError(
      `${app.name} could not be opened on this device. Pick another app, or copy the payment link.`,
    );
    setOpenFailed(true);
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

  const modals = (
    <>
      <QrScanner
        visible={scanning}
        onClose={closeScanner}
        onScanned={onScanned}
      />

      <SheetModal
        visible={pickingApp}
        title="Pay with"
        onClose={() => setPickingApp(false)}
      >
        <View style={styles.pickerHead}>
          <Mascot size={34} />
          <Text style={styles.pickerSub}>
            {validAmount ? formatINR(amount) : ''} to{' '}
            {payeeName.trim() || upiId.toLowerCase()} — tap an app and it
            opens ready to pay. BHIM/Paytm work best from the browser.
            PIN is entered only in that app.
          </Text>
        </View>
        <View style={styles.appGrid}>
          {orderedUpiApps(data.settings.lastUpiApp).map((app) => {
            const lastUsed = data.settings.lastUpiApp === app.id;
            return (
              <Pressable
                key={app.id}
                style={styles.appTile}
                onPress={() => void payWithApp(app)}
                accessibilityLabel={`Pay with ${app.name}`}
              >
                <View
                  style={[
                    styles.appIcon,
                    { backgroundColor: app.bg },
                    app.bg === '#FFFFFF' && styles.appIconBorder,
                  ]}
                >
                  {app.icon ? (
                    <Ionicons
                      name={app.icon as never}
                      size={26}
                      color={app.fg}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.appMark,
                        { color: app.fg },
                        app.mark.length > 2 && styles.appMarkSmall,
                      ]}
                    >
                      {app.mark}
                    </Text>
                  )}
                </View>
                <Text style={styles.appName} numberOfLines={2}>
                  {app.name}
                </Text>
                {lastUsed ? (
                  <View style={styles.lastUsedTag}>
                    <Text style={styles.lastUsedText}>Last used</Text>
                  </View>
                ) : app.note ? (
                  <Text style={styles.appNote}>{app.note}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        {payingSelf ? (
          <Text style={styles.pickerError}>
            Heads up: this is your own UPI ID — the app may decline it for
            security. Test with another person or a merchant QR.
          </Text>
        ) : null}
        {pickerError ? <Text style={styles.pickerError}>{pickerError}</Text> : null}
        <Pressable style={styles.copyBtn} onPress={() => void copyLink()}>
          <Ionicons
            name={copied ? 'checkmark' : 'copy-outline'}
            size={16}
            color={colors.ink}
          />
          <Text style={styles.copyText}>
            {copied ? 'Link copied' : 'Copy payment link instead'}
          </Text>
        </Pressable>
      </SheetModal>

      <SheetModal
        visible={confirming}
        title="Payment completed?"
        onClose={() => setConfirming(false)}
      >
        <Text style={styles.confirmText}>
          Did the {validAmount ? formatINR(amount) : ''} payment to{' '}
          {payeeName.trim() || upiId.toLowerCase()} go through in your UPI
          app{chosenApp ? ` (${chosenApp.name})` : ''}? Hisab cannot check
          this automatically, so nothing is logged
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
    </>
  );

  /* ---------------- Manual UPI ID (micro feature) ---------------- */
  if (stage === 'manual') {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          title="Pay to UPI ID"
          subtitle="No QR? Type the UPI ID instead"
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

        <Pressable
          style={styles.scanBtn}
          onPress={() => openScanner('manual')}
          accessibilityLabel="Scan a UPI QR code to pay"
        >
          <View style={styles.scanIcon}>
            <Ionicons name="qr-code-outline" size={24} color={colors.ink} />
          </View>
          <View style={styles.scanText}>
            <Text style={styles.scanTitle}>Scan &amp; Pay instead</Text>
            <Text style={styles.scanSub}>
              Faster — amount page opens by itself
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>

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

        <PrimaryButton
          label="Continue"
          disabled={!validId}
          onPress={() => {
            feedback.select();
            setStage('amount');
          }}
        />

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
                    setRawPayload(undefined);
                    setUpiId(payee.upiId);
                    setPayeeName(payee.name ?? '');
                    setAmountText(
                      payee.lastAmount ? String(payee.lastAmount) : '0',
                    );
                    setAmountFresh(!!payee.lastAmount);
                    setStage('amount');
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
          PIN is entered only in your UPI app. Hisab never asks for it.
        </Text>

        {modals}
      </ScrollView>
    );
  }

  /* ---------------- Amount page (scan lands here) ---------------- */
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.amountTop}>
        <Pressable
          style={styles.backBtn}
          onPress={() => {
            feedback.select();
            onBack();
          }}
          accessibilityLabel="Cancel payment"
        >
          <Ionicons name="close" size={19} color={colors.ink} />
        </Pressable>
        <Text style={styles.amountTopTitle}>Enter amount</Text>
        <Pressable
          style={styles.backBtn}
          onPress={() => openScanner('amount')}
          accessibilityLabel="Scan a different QR code"
        >
          <Ionicons name="qr-code-outline" size={18} color={colors.ink} />
        </Pressable>
      </View>

      <View style={styles.payeeCard}>
        <View style={styles.payeeBigAvatar}>
          <Text style={styles.payeeBigInitials}>{initials}</Text>
        </View>
        <View style={styles.payeeCardText}>
          <Text style={styles.payeeCardName} numberOfLines={1}>
            {payeeName.trim() || upiId.toLowerCase() || 'Payee'}
          </Text>
          <Text style={styles.payeeCardSub} numberOfLines={1}>
            {upiId.toLowerCase()}
          </Text>
        </View>
        <Mascot size={40} expression="coin" />
      </View>

      <View style={styles.amountDisplay}>
        <Text
          style={[styles.amountBig, !validAmount && styles.amountBigZero]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatINR(amount, amountText.includes('.') ? 2 : 0)}
        </Text>
        <Text style={styles.amountHint}>
          {amountFresh && validAmount
            ? 'Amount from QR — tap digits to change'
            : 'Tap digits to enter amount'}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollRow}
        style={styles.rowScroll}
      >
        {[50, 100, 200, 500, 1000].map((quick) => (
          <Pressable
            key={quick}
            style={[styles.chip, amount === quick && styles.chipOn]}
            onPress={() => {
              feedback.select();
              setAmountFresh(false);
              setAmountText(String(quick));
            }}
          >
            <Text
              style={[styles.chipText, amount === quick && styles.chipTextOn]}
            >
              {formatINR(quick)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.keypad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map(
          (key) => (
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
          ),
        )}
      </View>

      {!request.udhaarId && !request.billId ? (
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
      ) : null}

      <Field
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="What is this payment for?"
      />

      {payingSelf ? (
        <View style={styles.selfWarn}>
          <Ionicons name="shield-outline" size={18} color={colors.red} />
          <Text style={styles.selfWarnText}>
            This is your own UPI ID. UPI apps may decline paying yourself
            for security reasons — to test, pay another person or scan a
            merchant QR instead.
          </Text>
        </View>
      ) : null}

      <PrimaryButton
        label={validAmount ? `Pay ${formatINR(amount)}` : 'Pay'}
        disabled={!canPay}
        onPress={openAppPicker}
      />
      {openFailed ? (
        <Text style={styles.hint}>
          No UPI app opened on this device. Tap Pay and pick another app.
        </Text>
      ) : null}

      <Pressable
        style={styles.microLink}
        onPress={() => {
          feedback.select();
          setStage('manual');
        }}
        accessibilityLabel="Pay to a different UPI ID manually"
      >
        <Text style={styles.microLinkText}>Pay to a different UPI ID</Text>
      </Pressable>

      <Text style={styles.footnote}>
        Tap Pay, pick your UPI app, it opens ready to pay. PIN is entered
        only in that app — Hisab never asks for it.
      </Text>

      {modals}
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
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.paleLime,
    borderWidth: 1,
    borderColor: 'rgba(210,252,89,0.9)',
    borderRadius: 20,
    padding: 14,
    marginBottom: 16,
  },
  scanIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanText: { flex: 1 },
  scanTitle: { fontSize: 15.5, fontWeight: '800', color: colors.text },
  scanSub: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2, lineHeight: 16 },
  selfWarn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FDECEC',
    borderRadius: 16,
    padding: 13,
    marginBottom: 14,
  },
  selfWarnText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    color: '#8A1F1F',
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
  pickerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  pickerSub: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    color: colors.muted,
  },
  appGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 18,
  },
  appTile: {
    width: '25%',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  appIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appIconBorder: {
    borderWidth: 1,
    borderColor: colors.border,
  },
  appMark: { fontSize: 22, fontWeight: '900' },
  appMarkSmall: { fontSize: 13, letterSpacing: 0.2 },
  appName: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginTop: 7,
    lineHeight: 14,
  },
  lastUsedTag: {
    backgroundColor: colors.paleLime,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginTop: 4,
  },
  lastUsedText: { fontSize: 9, fontWeight: '800', color: colors.ink },
  appNote: {
    fontSize: 8.5,
    fontWeight: '600',
    color: colors.faint,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 11,
  },
  pickerError: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.red,
    lineHeight: 17,
    marginTop: 16,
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
  amountTop: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 16,
  },
  amountTopTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.4, color: colors.text },
  payeeCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.border,
    borderRadius: 22, padding: 15, marginBottom: 14,
  },
  payeeBigAvatar: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.lime,
    alignItems: 'center', justifyContent: 'center',
  },
  payeeBigInitials: { fontSize: 17, fontWeight: '900', color: colors.ink },
  payeeCardText: { flex: 1, minWidth: 0 },
  payeeCardName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3, color: colors.text },
  payeeCardSub: { fontSize: 12.5, fontWeight: '500', color: colors.muted, marginTop: 2 },
  amountDisplay: { alignItems: 'center', paddingVertical: 10, marginBottom: 8 },
  amountBig: { fontSize: 54, fontWeight: '800', letterSpacing: -2, color: colors.text },
  amountBigZero: { color: colors.faint },
  amountHint: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 4 },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 14 },
  key: {
    width: '31.5%', backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: 'rgba(23,22,27,0.06)',
    borderRadius: 16, paddingVertical: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '700', color: colors.text },
  microLink: { alignItems: 'center', paddingVertical: 13 },
  microLinkText: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
});
