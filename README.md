# Hisab

**Hisab-kitab, bina notebook ke.**

Expense + Udhaar + Pending Income tracker for Indian freelancers and
connectors. React Native (Expo, TypeScript), offline-first, no sign-up
needed to start. Built point-to-point from the approved mockup
(design lock: 18 Dec 2026).

## Run it

```bash
npm install
npx expo start
```

Then scan the QR code with **Expo Go** on your phone (iPhone 13 is the
reference viewport, 390×844), or press `a` / `i` for an emulator/simulator.

## Screens

- **Dashboard** — ink hero card with lime 68% budget ring, blue
  "This Week" and lavender "Money Saved" tiles (no icons, sparklines),
  white Hisab AI card, bright green Weekly Overview chart.
- **Statistics** — Week/Month/Year segmented control, ink Total
  Spending card, category split bar + rows.
- **Add Expense** — functional keypad, category chips, voice-note row.
  Saving persists to AsyncStorage and updates dashboard totals.
- **Udhaar** — They owe me / I owe, pending list, pending client
  income card, WhatsApp reminders.
- **Profile** — account card, settings, Sound & Haptics toggle,
  OneGuy promo card.

## Haptics & premium sounds

Every interaction has tasteful feedback, centralised in
`src/feedback.ts`:

- Nav tab taps: light impact haptic + very soft tap sound
- Category chips / segmented controls: selection haptic + toggle sound
- Centre Add button: medium impact + soft open chime
- Keypad: light haptic + very soft tick
- Save Expense: success notification haptic + success chime

Sounds are small generated `.wav` files in `assets/sounds/` (soft sine
envelopes — premium, not gamey) played via `expo-audio`, respecting the
platform silent-mode defaults. Turn everything off anytime with the
**Sound & Haptics** toggle in Profile; the choice is persisted in
AsyncStorage.

## Design lock

- Palette: `#3760F9` blue, `#17161B` ink, `#D2FC59` lime,
  `#DAD9FB` lavender, bright green chart `#65D91F`/`#A6F750`.
- No emojis in UI — icons only (Ionicons). Strong text contrast.
- Nav bar: white integrated bar, icons only (no labels), filled black
  active icon, outline grey inactive, centre green gradient circle
  with sparkle sitting **level** with the other icons (not popped up).
  Distinct icons: Home / Stats / Add / Udhaar (wallet) / Profile.

## Widgets (approved, native build later)

Five approved medium home-screen widgets — Ink Today, Blue This Week,
Lavender Udhaar Pending, Green Budget, White Budget — are specced in
[docs/WIDGETS.md](docs/WIDGETS.md), including deep links
(`hisab://add`, `hisab://voice`, `hisab://udhaar`). They need native
WidgetKit (iOS) + AppWidget (Android) code via an EAS/native build;
they do not run in Expo Go, so they are not in this MVP.

## Tech

- Expo SDK 58, React Native, TypeScript (strict)
- State: React context store (`src/store.tsx`) + AsyncStorage
  persistence, seeded with the mockup numbers (today ₹320)
- `react-native-svg` for budget ring, sparklines, bar charts
- `expo-haptics` + `expo-audio` for feedback

## Roadmap

- **Home-screen widgets** (Android AppWidget + iOS WidgetKit via Expo
  config plugins): today/month/udhaar totals with + Expense / + Udhaar /
  Voice deep links. Widgets need a native development build
  (`npx expo run:android` / EAS Build) — they do not run in Expo Go.
- Voice note entry (Malayalam/English speech-to-text)
- Android GPay/PhonePe notification auto-popup; iOS share-sheet OCR
- Supabase sync/backup, family shared hisab, PDF/Excel export
  (Premium ₹499/year)

> Binary assets (sounds + icons) are generated on `npm install` via
> `scripts/generate-assets.js`, so the repo stays text-only.
