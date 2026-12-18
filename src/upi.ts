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

export interface UpiUrlInput {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  /**
   * Original scanned/pasted QR payload, preserved verbatim. Merchant
   * QRs carry verification params (mc/tr/mode/sign...) — rebuilding the
   * link from parsed fields strips them and UPI apps decline the
   * payment for security reasons. Only the amount (and name/note if
   * the user edits them) is patched into the original payload, and
   * signed payloads are never modified at all.
   */
  rawPayload?: string;
}

/** Percent-encode per RFC 3986: %20 for spaces, never '+'. */
function enc(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function buildUpiUrl(input: UpiUrlInput): string {
  if (input.rawPayload) return patchRawPayload(input);
  // Person-to-person link: pa/pn/am/cu/tn only. No invented merchant
  // params (mc/tr) — they trigger merchant verification against a
  // personal ID and the payment fails. The '@' in pa stays unencoded;
  // several UPI apps never decode that field.
  const parts = [`pa=${input.upiId.trim().toLowerCase()}`];
  if (input.payeeName?.trim()) parts.push(`pn=${enc(input.payeeName.trim())}`);
  if (input.amount && input.amount > 0) {
    parts.push(`am=${input.amount.toFixed(2)}`);
  }
  parts.push('cu=INR');
  if (input.note?.trim()) parts.push(`tn=${enc(input.note.trim().slice(0, 80))}`);
  return `upi://pay?${parts.join('&')}`;
}

/**
 * Patch amount/name/note into the original QR payload, preserving
 * every other segment byte-for-byte (order and encoding included).
 * Signed payloads (sign=...) are returned untouched — any edit would
 * break the signature; the QR's own amount is then what gets paid.
 */
function patchRawPayload(input: UpiUrlInput): string {
  const raw = (input.rawPayload as string).trim();
  const qIndex = raw.indexOf('?');
  if (qIndex < 0) return raw;
  const base = raw.slice(0, qIndex);
  const segments = raw.slice(qIndex + 1).split('&').filter(Boolean);
  const keyOf = (seg: string) => seg.split('=')[0].toLowerCase();
  if (segments.some((seg) => keyOf(seg) === 'sign')) return raw;

  const setParam = (key: string, value: string | undefined) => {
    const i = segments.findIndex((seg) => keyOf(seg) === key);
    if (value === undefined) return;
    if (i >= 0) segments[i] = `${key}=${value}`;
    else segments.push(`${key}=${value}`);
  };
  if (input.amount && input.amount > 0) {
    setParam('am', input.amount.toFixed(2));
  }
  // Only patch pn/tn when they differ from what the QR carried, so an
  // untouched scan stays byte-identical to the printed QR.
  const original = parseUpiPayload(raw);
  if (input.payeeName?.trim() && input.payeeName.trim() !== original?.payeeName) {
    setParam('pn', enc(input.payeeName.trim()));
  }
  if (input.note?.trim() && input.note.trim() !== original?.note) {
    setParam('tn', enc(input.note.trim().slice(0, 80)));
  }
  if (!segments.some((seg) => keyOf(seg) === 'cu')) segments.push('cu=INR');
  return `${base}?${segments.join('&')}`;
}

/** Parse a scanned/pasted upi://pay payload (QR contents). */
export function parseUpiPayload(
  raw: string,
): {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
  /** Original payload verbatim (merchant verification params intact). */
  rawPayload?: string;
  /** True when the QR carries merchant params (mc/tr/mode/sign). */
  isMerchant?: boolean;
} | null {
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
      rawPayload: text,
      isMerchant: ['mc', 'tr', 'mode', 'sign', 'orgid', 'mid'].some((k) =>
        params.has(k),
      ),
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
  /** Small warning under the tile (browser-payment blockers). */
  note?: string;
}

export const UPI_APPS: UpiApp[] = [
  // Recommended first: these accept one-tap intent payments opened
  // from the browser. PhonePe/Google Pay block browser-launched
  // payments to personal UPI IDs (anti-fraud policy) and decline with
  // "declined for security reasons", so they sit later with a note —
  // still one tap if the user wants them.
  { id: 'bhim', name: 'BHIM UPI', mark: '₹', bg: '#FFFFFF', fg: '#E87722', prefixes: ['bhim://upi/pay', 'bhim://pay'] },
  { id: 'paytm', name: 'Paytm', mark: 'paytm', bg: '#FFFFFF', fg: '#00B9F1', prefixes: ['paytmmp://pay', 'paytmmp://upi/pay'] },
  { id: 'whatsapp', name: 'WhatsApp Pay', mark: '', bg: '#25D366', fg: '#FFFFFF', icon: 'logo-whatsapp', prefixes: ['whatsapp-consumer://upi/pay', 'whatsapp://pay'] },
  { id: 'amazonpay', name: 'Amazon Pay', mark: 'a', bg: '#FF9900', fg: '#131921', prefixes: ['amazonpay://upi/pay'] },
  { id: 'cred', name: 'CRED', mark: 'CRED', bg: '#17161B', fg: '#FFFFFF', prefixes: ['credpay://upi/pay'] },
  { id: 'gpay', name: 'Google Pay', mark: 'G', bg: '#FFFFFF', fg: '#4285F4', prefixes: ['tez://upi/pay', 'gpay://upi/pay'], note: 'may block browser payments' },
  { id: 'phonepe', name: 'PhonePe', mark: 'Pe', bg: '#5F259F', fg: '#FFFFFF', prefixes: ['phonepe://pay', 'phonepe://upi/pay'], note: 'may block browser payments' },
  { id: 'other', name: 'Other UPI app', mark: '', bg: '#DAD9FB', fg: '#17161B', icon: 'apps-outline', prefixes: ['upi://pay'] },
];

export const UPI_APP_IDS = UPI_APPS.map((a) => a.id);

export function upiAppById(id: string | undefined): UpiApp | undefined {
  return UPI_APPS.find((a) => a.id === id);
}

/** Picker order: recommended apps first; last-used jumps first only
 *  when it is not a known browser-payment blocker. */
export function orderedUpiApps(lastAppId: string | undefined): UpiApp[] {
  const last = upiAppById(lastAppId);
  if (!last || last.note) return UPI_APPS;
  return [last, ...UPI_APPS.filter((a) => a.id !== last.id)];
}

/** App-specific payment URLs for one app, most-preferred first. */
export function buildUpiAppUrls(app: UpiApp, input: UpiUrlInput): string[] {
  const generic = buildUpiUrl(input);
  const query = generic.slice(generic.indexOf('?'));
  return app.prefixes.map((prefix) => `${prefix}${query}`);
}
