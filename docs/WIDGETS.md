# Hisab Home-Screen Widgets — Approved Spec

Status: **approved by Muzammil ("Perfect"), 18 Dec 2026.**
Five medium widgets, same design system as the app (palette
`#3760F9` blue, `#17161B` ink, `#D2FC59` lime, `#DAD9FB` lavender,
bright green `#65D91F`/`#A6F750`; icons only, no emojis; strong contrast).

These are **not implemented in the Expo Go MVP** — home-screen widgets
require native code. Implement later with:

- **iOS:** WidgetKit extension (SwiftUI), App Group shared storage
  for the latest totals.
- **Android:** AppWidget (Kotlin/RemoteViews or Glance), shared
  preferences for the latest totals.
- **Build:** Expo config plugin + EAS development/production build
  (`npx expo run:ios` / `run:android` locally, or EAS Build).
  Widgets do not run in Expo Go.

## Deep links

| Link | Opens |
| --- | --- |
| `hisab://add` | Add Expense screen |
| `hisab://voice` | Add Expense with voice note active |
| `hisab://udhaar` | Udhaar tab |

Scheme `hisab` is already set in `app.json`. The app must handle these
URLs on cold start and while running, and the widget buttons below
must use exactly these links.

## The five approved medium widgets

### 1. Ink — Today
- Ink `#17161B` finish, lime accents.
- Label "Today", amount **₹320**, sub-line **Balance ₹18,450 ·
  Safe ₹640/day**.
- Buttons: **+ Expense** (`hisab://add`, lime pill) and **Voice**
  (`hisab://voice`, translucent pill with mic icon).

### 2. Blue — This Week
- Blue `#3760F9` finish, white text.
- Label "This Week", amount **₹3,240**, **+12.5%** pill (lime) +
  "vs last week".
- White sparkline with lime end dot, matching the dashboard tile.
- Tap opens the app (Statistics).

### 3. Lavender — Udhaar Pending
- Lavender `#DAD9FB` finish, ink text.
- Label "Udhaar Pending", amount **₹6,200**, sub-line
  **3 people · 1 overdue**.
- Button: **Send reminders** (ink pill, lime text) →
  `hisab://udhaar`.

### 4. Green — Budget
- Bright green gradient (`#A6F750` → `#65D91F`), dark-green text.
- Label "December Budget", **68% used**, progress bar
  (white track, ink/dark fill) with **₹23,550 of ₹34,600** caption.
- Buttons: **+ Add** (`hisab://add`, ink pill) and **Voice**
  (`hisab://voice`, white pill).

### 5. White — Budget
- Same layout as #4, white finish: ink text, green progress fill,
  lime **+ Add** pill, outline **Voice** pill.
- For light wallpapers / users who prefer the quiet finish.

## Data & refresh

- Widget reads a small snapshot (today total, week total, balance,
  safe-per-day, udhaar pending + overdue count, budget used %) written
  by the app on every expense/udhaar change to shared storage
  (App Group `group.in.oneguy.hisab` on iOS, shared prefs on Android).
- Refresh timelines on app foreground and after each save; no network
  needed (offline-first, data stays on device in v1).
- Amounts formatted Indian style (₹18,450), matching the app.

## Notes

- Medium size only for v1 (iOS `systemMedium`, Android ~4×2 cells);
  small/large variants can reuse the same finishes later.
- Keep corner radius and padding consistent with the app cards
  (26pt radius feel, 16pt padding) so widgets sit premium on any
  wallpaper.
