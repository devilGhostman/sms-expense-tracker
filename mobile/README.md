# Ledger — SMS Expense Tracker (React Native)

Bare React Native port of the Android SMS Expense Tracker, with a refreshed teal UI.

Privacy-first: reads bank debit SMS on-device (Android), stores locally, no cloud or accounts.

## Features

- **Overview** — month hero total, year / all-time stats, method ring chart, month list, recent txns
- **Calendar** — day-grouped spends, income / expense / net, expandable rows
- **Add transaction** — amount keypad, categories, payment methods, income or expense
- **SMS import** (Android) — same parser rules as the Kotlin app (UPI, cards, bills, investment)
- **Manual delete** — SMS rows stay; only manual entries can be removed
- Light / dark system theme

## Requirements

- Node 22+
- Android Studio / SDK (for Android)
- Xcode (optional; SMS import is Android-only; iOS uses demo + manual entry)

## Run

```bash
cd mobile
npm install
npm start
```

In another terminal:

```bash
npm run android
# or
npm run ios
```

## SMS permission

Android needs `READ_SMS`. Grant it on first launch so the inbox can be scanned. iOS and environments without SMS access can continue with **demo data** or manual entry.

## Project layout

```
mobile/src/
  data/          models, SMS parser, inbox, SQLite DAO, MMKV settings, repository
  domain/        month summarizer (mirrors ExpenseSummarizer.kt)
  hooks/         useExpenseStore, useNotifications
  ui/            screens, theme, components
```

## Notes

- Transaction persistence uses [OP-SQLite](https://op-engineering.github.io/op-sqlite/) with indexed month queries and a `month_summaries` cache. Existing MMKV transaction JSON is imported once on upgrade.
- [MMKV](https://github.com/mrousavy/react-native-mmkv) remains for SMS scan watermark and notification preferences only.
- Month screens virtualize with [LegendList](https://github.com/LegendApp/legend-list); an in-memory LRU keeps the last six detailed month snapshots.
- Bill reminder/payment pairs with the same title + amount are deduped per month, matching the Android app.
- Dashboard spend totals count Bills / UPI / Debit / Credit categories the same way as the original.
