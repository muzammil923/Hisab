/**
 * UPI Intent helpers (Level 1 payments).
 *
 * Hisab builds a standard upi://pay link and hands it to the UPI app
 * the user picks in the "Pay with" sheet (never silently to the phone's
 * default UPI app), where the PIN is entered. Hisab
 * never sees or asks for the PIN, and UPI intent gives no reliable
 * success callback — the user confirms completion in Hisab afterwards.
 */

export interface UpiPayRequest {
  /** Prefilled payee UPI ID, if known. */
  upiId?: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  categoryId?: string;
  accountId?: string;
  /** When set, confirming records an udhaar repayment instead. */
  udhaarId?: string;
  /** When set, confirming marks this bill paid. */
  billId?: string;
  /** Open the QR scanner immediately (dashboard Scan & Pay). */
  autoScan?: boolean;
}

const UPI_ID_RE = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z][a-zA-Z0-9.\-]{1,}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_RE.test(value.trim());
}

export function buildUpiUrl(input: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}): string {
  const params = new URLSearchParams();
  params.set('pa', input.upiId.trim().toLowerCase());
  if (input.payeeName?.trim()) params.set('pn', input.payeeName.trim());
  if (input.amount && input.amount > 0) {
    params.set('am', input.amount.toFixed(2));
  }
  params.set('cu', 'INR');
  if (input.note?.trim()) params.set('tn', input.note.trim().slice(0, 80));
  return `upi://pay?${params.toString()}`;
}

/** Parse a scanned/pasted upi://pay payload (QR contents). */
export function parseUpiPayload(
  raw: string,
): { upiId: string; payeeName?: string; amount?: number; note?: string } | null {
  const text = raw.trim();
  if (isValidUpiId(text)) return { upiId: text.toLowerCase() };
  if (!text.toLowerCase().startsWith('upi://pay')) return null;
  try {
    const query = text.slice(text.indexOf('?') + 1);
    const params = new URLSearchParams(query);
    const pa = params.get('pa') ?? '';
    if (!isValidUpiId(pa)) return null;
    const am = Number(params.get('am'));
    return {
      upiId: pa.toLowerCase(),
      ...(params.get('pn') ? { payeeName: params.get('pn') as string } : {}),
      ...(Number.isFinite(am) && am > 0 ? { amount: am } : {}),
      ...(params.get('tn') ? { note: params.get('tn') as string } : {}),
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* UPI app picker                                                      */
/* ------------------------------------------------------------------ */

/**
 * Apps offered in the "Pay with" popup. Tapping Pay ALWAYS shows this
 * picker first (Muzammil's explicit ask) instead of redirecting to the
 * phone's default UPI app. Each app is opened through its own UPI
 * scheme prefix with the same pa/pn/am/cu/tn parameters as the generic
 * upi://pay link; prefixes follow the published UPI intent conventions
 * (Juspay / Solidgate / Adyen scheme tables). `prefixes` are tried in
 * order, then the generic upi://pay link as a final fallback.
 */
export interface UpiApp {
  id: string;
  name: string;
  /** Short brand mark shown in the picker tile. */
  mark: string;
  /** Tile background / mark colours (brand colours). */
  bg: string;
  fg: string;
  /** Ionicons glyph instead of a text mark, when one fits. */
  icon?: string;
  /** Scheme prefixes, e.g. 'tez://upi/pay', tried in order. */
  prefixes: string[];
}

export const UPI_APPS: UpiApp[] = [
  { id: 'gpay', name: 'Google Pay', mark: 'G', bg: '#FFFFFF', fg: '#4285F4', prefixes: ['tez://upi/pay', 'gpay://upi/pay'] },
  { id: 'phonepe', name: 'PhonePe', mark: 'Pe', bg: '#5F259F', fg: '#FFFFFF', prefixes: ['phonepe://pay', 'phonepe://upi/pay'] },
  { id: 'paytm', name: 'Paytm', mark: 'paytm', bg: '#FFFFFF', fg: '#00B9F1', prefixes: ['paytmmp://pay', 'paytmmp://upi/pay'] },
  { id: 'whatsapp', name: 'WhatsApp Pay', mark: '', bg: '#25D366', fg: '#FFFFFF', icon: 'logo-whatsapp', prefixes: ['whatsapp-consumer://upi/pay', 'whatsapp://pay'] },
  { id: 'bhim', name: 'BHIM UPI', mark: '₹', bg: '#FFFFFF', fg: '#E87722', prefixes: ['bhim://upi/pay', 'bhim://pay'] },
  { id: 'amazonpay', name: 'Amazon Pay', mark: 'a', bg: '#FF9900', fg: '#131921', prefixes: ['amazonpay://upi/pay'] },
  { id: 'cred', name: 'CRED', mark: 'CRED', bg: '#17161B', fg: '#FFFFFF', prefixes: ['credpay://upi/pay'] },
  { id: 'other', name: 'Other UPI app', mark: '', bg: '#DAD9FB', fg: '#17161B', icon: 'apps-outline', prefixes: ['upi://pay'] },
];

export const UPI_APP_IDS = UPI_APPS.map((a) => a.id);

export function upiAppById(id: string | undefined): UpiApp | undefined {
  return UPI_APPS.find((a) => a.id === id);
}

/** Picker order: last-used app first, the rest in their usual order. */
export function orderedUpiApps(lastAppId: string | undefined): UpiApp[] {
  const last = upiAppById(lastAppId);
  if (!last) return UPI_APPS;
  return [last, ...UPI_APPS.filter((a) => a.id !== last.id)];
}

/** App-specific payment URLs for one app, most-preferred first. */
export function buildUpiAppUrls(
  app: UpiApp,
  input: { upiId: string; payeeName?: string; amount?: number; note?: string },
): string[] {
  const generic = buildUpiUrl(input);
  const query = generic.slice(generic.indexOf('?'));
  return app.prefixes.map((prefix) => `${prefix}${query}`);
}
