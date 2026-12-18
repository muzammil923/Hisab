# Hisu — Hisab's Mascot & USP

**Hisu keeps your hisab.**

Hisu is the lime rounded-square mascot: big glossy eyes (both
always open — no wink), rosy blush cheeks, and a clean
simple smile. NO black curl/loop/hook mark near the mouth in any
pose (Muzammil, 18 Dec 2026).
He is Hisab's money buddy — the friendly face of "India's happiest
hisab". The interface is built point-to-point around him (Muzammil's
mockup, 18 Dec 2026): dashboard, udhaar empty state and payment
success all star Hisu.

## Personality

- Cheeky money buddy. Smiles at udhaar, celebrates saves, worries
  before you do about bills.
- Short, sweet lines. Never shames the user, never guilt-trips.
- Every line is driven by real local data (over budget, bill due,
  udhaar ageing, logging streak). No fake numbers, ever.

## Expressions (`src/components/Mascot.tsx`, glossy 3D artwork in `src/mascotAssets.ts`)

| Expression | Look | Used for |
|---|---|---|
| `happy` | Both big glossy eyes open + blush + clean simple smile (no mouth curl) | Meet Hisu card, Pay UPI, Profile, reminders |
| `celebrating` | Both eyes open, clean smile, arms up + confetti (`arms` prop) | Payment/save success screen, goal complete, under budget |
| `worried` | Raised brows, wavy mouth, sweat drop | Over budget, bill due, wrong PIN |
| `sleeping` | Sleepy open heavy-lidded eyes, yawn, blush, zzz | Empty states, loading, PIN lock idle |
| `thinking` | Both eyes open, hand on chin + light bulb | Insight moments |

## Placement rules

- One Hisu per screen, maximum. He is the USP, not wallpaper.
- Dashboard: big Hisu in the pale-lime "Meet Hisu" card with a real
  one-line tip and a black "Say Hi" pill.
- Udhaar empty: big sleeping Hisu on a lavender blob, "No udhaar
  yet", black Add Udhaar button, lavender tip card.
- Payment/save success: confetti, green check, celebrating Hisu with
  arms, receipt card, lime Done, Share Receipt. Shown only after the
  user confirms a UPI payment (UPI Intent has no callback) — honest
  by design. Receipt reference is a Hisab ref, not a bank txn ID.
- Empty states elsewhere: sleeping Hisu on lavender blob.
- PIN lock: Hisu guards the hisab (worried after a wrong PIN).

## Do / Don't

- Do: lime face, black strokes, rounded-square shape, real figures,
  gentle humour, short lines.
- Don't: emojis in UI, fake data, shame copy, sound effects,
  gradients in UI, multiple mascots competing on one screen, changing
  the face DNA (both eyes open, blush, clean simple smile —
  never a black curl/loop/hook mark near the mouth).

## Marketing angles

- USP line: **"India's happiest hisab"** — Finance, made friendly.
- "Meet Hisu — he keeps my hisab."
- WhatsApp share text (in-app, Profile/Reports):
  "Meet Hisu — he keeps my hisab. Expenses, udhaar, pending client
  income and UPI payments, all in one place. Try Hisab free: <link>"
- Sticker set: happy smile, celebrating save, worried bill due,
  sleeping empty hisab, thinking insight, holding-coin.
- App-store screenshot captions:
  - "Hisu keeps your hisab"
  - "Udhaar? Hisu smiles. You collect."
  - "Bills due? Hisu worries first."
  - "Save. Hisu celebrates."
  - "India's happiest hisab"
