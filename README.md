# Ledger — Local SMS Expense Tracker

Ledger reads bank SMS on your Android phone, turns them into transactions, and adds up what you spent. Data is stored on the device. There is no account, server or cloud sync.

## How it works

```
SMS inbox ──► parser ──► transactions (SQLite) ──► monthly, yearly and all-time totals
```

1. You grant SMS permission.
2. The app scans the inbox when it opens or when you refresh. Later scans only read messages since the last one.
3. The parser picks out payment messages and extracts the amount, payment method (UPI, debit card, credit card, other), account or card ending and a confidence score.
4. Transactions are saved locally. Rescanning does not create duplicates.
5. Totals are calculated from the saved transactions.

A message that arrives while the app is closed can trigger a notification, and is added to the ledger on the next scan.

## Features

- **Overview** — month, year and all-time spend, breakdown by category, recent transactions
- **Calendar** — spends grouped by day, with income, expense and net
- **Insights** — spend trends, top merchants, recurring and unusual spends
- **Bills** — recurring and one-off bills with due-date reminders
- **Lending** — money lent to people and their repayments
- **Manual entries** — add income or expenses the SMS scan does not cover
- **Categories** — custom categories, budgets, and rules that apply your choice to similar merchants
- **Corrections** — review low-confidence matches, ignore messages, exclude or mark transactions reimbursed
- **Notifications** — new expense, budget at 80% / 100%, daily and weekly summaries
- **App lock** — PIN and biometrics
- **Export and restore** — CSV export, full JSON backup

## Parsing rules

The parser is keyword and pattern based, written for Indian bank SMS with amounts in `Rs`, `INR` or `₹`.

| Message | Result |
|---------|--------|
| Debit, spend, payment or UPI transfer | Imported as an expense |
| OTP, failed or declined, refund, cashback, due notice | Skipped |
| Money received or credited | Skipped, except credit card bill payments. Add income manually |
| Generated bill or credit card statement | Kept for reminders, not counted as spend |

Not every imported message counts towards spend. SMS titled `Investment` or `Other` are left out until you assign a category, and repeated bill messages with the same title and amount are counted once per month.

A bank that words its messages differently may be missed or misread. The rules are in [smsExpenseParser.ts](mobile/src/data/parser/smsExpenseParser.ts).

## Privacy

- SMS are read and parsed on the device. The app's source makes no network requests.
- The database (`expenses.db`) is **not encrypted**, and stores the full text of each imported SMS.
- JSON backups include that SMS text in plain form. Share and store them with care.
- Android system backup is turned off for the React Native app.
- The manifest declares the `INTERNET` permission, which React Native uses to load code during development.

## Repository layout

| Path | Contents |
|------|----------|
| [mobile/](mobile/) | React Native app. This is the current one |
| [app/](app/) | Earlier native Android app (Kotlin, Jetpack Compose, Room) with a smaller feature set |

Inside `mobile/src`:

| Folder | Contents |
|--------|----------|
| `data/` | SMS reading, parser, SQLite storage, backup, repository |
| `domain/` | Totals, bills, lending and spend insights |
| `hooks/` | App state |
| `ui/` | Screens, components, theme |
| `notifications/`, `security/` | Reminders and app lock |

Native SMS reading and notifications are in `mobile/android/app/src/main/java/com/localexpensetracker/`.

## Quick start

You need Node 22.11 or later and the Android SDK.

```bash
cd mobile
npm install
npm start          # Metro bundler
npm run android    # in a second terminal
```

SMS import works on Android only. On iOS the app shows demo data and supports manual entry.

## Commands

Run these from `mobile/`.

| Command | Description |
|---------|-------------|
| `npm start` | Start Metro |
| `npm run android` | Build and run on Android |
| `npm run ios` | Build and run on iOS |
| `npm test` | Run Jest tests |
| `npm run lint` | Run ESLint |

Release builds read signing details from `mobile/android/keystore.properties` or the `MYAPP_UPLOAD_*` environment variables. Keep the keystore and passwords out of version control.

For the Kotlin app, from the repository root:

```bash
./gradlew :app:assembleDebug
./gradlew :app:testDebugUnitTest
```
