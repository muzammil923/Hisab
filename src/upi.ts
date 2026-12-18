/**
 * UPI Intent helpers (Level 1 payments).
 *
 * Hisab builds a standard upi://pay link and hands it to the user's
 * UPI app (GPay / PhonePe / Paytm), where the PIN is entered. Hisab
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
