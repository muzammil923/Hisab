# Hisab

**Hisab-kitab, bina notebook ke.**

A one-place personal accounts app for Indian freelancers and connectors:
accounts, transactions, budgets, bills, udhaar, pending income, savings
goals, statistics and reports — all offline-first, no sign-up needed.
React Native (Expo, TypeScript), iOS + Android + web preview. Built
point-to-point from the approved mockup (design lock: 18 Dec 2026).

**Live preview:** https://hisab-muzamuzammil43-5957s-projects.vercel.app

## Run it

```bash
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your phone (iPhone 13 is the
reference viewport, 390×844), press `a` / `i` for an emulator/simulator,
or `w` for web. Binary assets (icons) are generated on
`npm install` via `scripts/generate-assets.js`, so the repo stays
text-only.

## Features — everything works, all persisted on device

- **Dashboard** — ink hero card with lime budget ring computed from your
  real monthly budget, blue "This Week" and lavender "Money Saved" tiles
  (no icons, sparklines from real daily data), Hisab AI insight computed
  from your top spending category, bright green Weekly Overview chart
  from real daily spending, accounts summary, quick actions, upcoming
  bills, recent transactions.
- **Accounts & wallets** — Cash, Bank, UPI, Card with live balances
  derived from transactions; add/edit/delete accounts; transfer money
  between accounts.
- **Transactions** — income, expense and transfer with category,
  account, date, note and payment mode; edit/delete from History;
  search + filter by type, category, account and month.
- **Categories** — presets plus your own custom categories, created
  right from the Add screen.
- **Budgets** — overall monthly budget + per-category budgets with
  progress bars and over-budget states; the dashboard ring and
  safe-to-spend-per-day come from these.
- **Bills & recurring** — rent, EMI, SIP, subscriptions and recurring
  income with due dates; mark paid/received to create the transaction
  and roll the due date forward.
- **Udhaar** — they owe me / I owe, add people, partial payments,
  settle, payment history, one-tap WhatsApp reminders. Pending client
  income with due dates; mark received to book the income.
- **Savings goals** — targets, add money, progress tracking.
- **Statistics** — week/month/year from real data, income vs expense,
  category split, top spending.
- **Reports & export** — monthly summary, CSV export (month or all),
  JSON backup export and restore-by-paste import.
- **Add screen** — expense/income/transfer modes, functional keypad,
  one horizontal category row (no date/payment-method UI — auto today,
  auto last-used account), note with voice
  input on web (SpeechRecognition, English/Malayalam) and typed note
  everywhere else.
- **Pay via UPI (Level 1 — UPI Intent)** — pay anyone by UPI ID from
  Dashboard quick actions or Profile; amount, note, account and
  category pre-filled into a standard `upi://pay` link that opens
  GPay/PhonePe/Paytm, where the PIN is entered. QR code + copyable
  payment link for scanning/sharing, recent payees for one-tap refill,
  paste a UPI QR payload to auto-fill. Udhaar "I owe" entries and due
  bills get Pay via UPI buttons; udhaar owed to you and pending income
  get Request via UPI (shareable link/QR using your own UPI ID from
  Profile). Hisab never asks for a UPI PIN, and because UPI intent has
  no reliable success callback, the expense/settlement is logged only
  after you confirm the payment completed. Camera QR scanning arrives
  with the native build.
- **Profile & settings** — edit name, English/മലയാളം key labels,
  4-digit PIN app lock, reminders toggle, Haptics toggle,
  premium plan toggle, reset data, OneGuy promo.
- **Haptics** — every interaction has tasteful haptic feedback
  (`src/feedback.ts`): light impact on tabs, keypad and Add,
  selection tick on chips, success haptic on save.
  Toggle in Profile.

## Local-only storage, no dummy data

Hisab starts completely clean — **zero dummy/seed data**. A fresh
install shows ₹0 everywhere: no transactions, udhaar, bills, goals,
pending income, budgets or payees. The only defaults are preset
categories and four accounts (Cash, UPI, Bank, Card) at ₹0 opening
balance, all editable/deletable, plus an optional dismissible
first-run prompt for your name and UPI ID.

All data lives **only on your phone** in AsyncStorage
(`hisab.data.v3`; browser localStorage in the web preview) — no
server, no account, no sign-up. Upgrading from older versions wipes
the old dummy-data keys (`hisab.data.v2`/`v1`) once, then never again.
Reset data in Profile returns to the same clean ₹0 state. JSON
backup export/import in Reports moves your hisab between phones.
Amounts use Indian formatting (₹1,23,456).

## Design lock

- Palette: `#3760F9` blue, `#17161B` ink, `#D2FC59` lime,
  `#DAD9FB` lavender, bright green chart `#65D91F`/`#A6F750`.
- No emojis in UI — icons only (Ionicons). Strong text contrast.
- Nav bar: white integrated bar, icons only (no labels), filled black
  active icon, outline grey inactive, centre green gradient circle
  with sparkle sitting **level** with the other icons (not popped up).
  Distinct icons: Home / Stats / Add / Udhaar (wallet) / Profile.
  Extra features (Accounts, Budgets, Bills, Goals, History, Reports)
  open from Dashboard quick actions and the Profile menu.

## Widgets (approved, native build later)

Five approved medium home-screen widgets — Ink Today, Blue This Week,
Lavender Udhaar Pending, Green Budget, White Budget — are specced in
[docs/WIDGETS.md](docs/WIDGETS.md), including deep links
(`hisab://add`, `hisab://voice`, `hisab://udhaar`). They need native
WidgetKit (iOS) + AppWidget (Android) code via an EAS/native build;
they do not run in Expo Go.

## Tech

- Expo SDK 58, React Native, TypeScript (strict)
- State: React context store (`src/store.tsx`) + AsyncStorage
  persistence; every figure on every screen is computed from the
  stored transactions/accounts
- `react-native-svg` for budget ring, sparklines, bar charts
- `expo-haptics` for feedback, `expo-sharing` +
  `expo-file-system` for native export (web download fallback)

## Roadmap

- Camera QR scanning for UPI payments (native build), home-screen
  widgets (native build), Android GPay/PhonePe
  notification auto-popup, iOS share-sheet OCR
- Native speech-to-text, Supabase sync/backup, family shared hisab
