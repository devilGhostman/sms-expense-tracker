import { Platform } from 'react-native';
import NativeSmsInbox from '../../specs/NativeSmsInbox';
import { ExpenseTransaction } from '../model/types';
import { parseSmsExpense } from '../parser/smsExpenseParser';

type RawSms = {
  id: string;
  body: string;
  date: number;
};

export type InboxReadResult = {
  transactions: ExpenseTransaction[];
  latestTimestampMillis: number;
};

type ReadInboxOptions = {
  minDateMillis?: number;
  maxCount?: number;
};

function getNativeSmsInbox() {
  return Platform.OS === 'android' ? NativeSmsInbox : null;
}

export function isSmsReadingSupported(): boolean {
  return getNativeSmsInbox() != null;
}

export async function readExpensesFromInbox(
  options: ReadInboxOptions = {},
): Promise<InboxReadResult> {
  const nativeSmsInbox = getNativeSmsInbox();
  if (!nativeSmsInbox) {
    return { transactions: [], latestTimestampMillis: 0 };
  }

  const rawList = (await nativeSmsInbox.listInbox(
    options.maxCount ?? 100_000,
    options.minDateMillis ?? 0,
  )) as ReadonlyArray<RawSms>;
  const parsed: ExpenseTransaction[] = [];
  let latestTimestampMillis = 0;
  for (const sms of rawList) {
    const body = sms.body;
    const timestampMillis = Number(sms.date);
    if (!body || !timestampMillis) continue;
    latestTimestampMillis = Math.max(latestTimestampMillis, timestampMillis);
    const txn = parseSmsExpense(body, timestampMillis);
    if (txn) parsed.push(txn);
  }
  return { transactions: parsed, latestTimestampMillis };
}

/** Sample Indian bank SMS for demos / iOS / emulators without inbox access. */
export function demoInboxMessages(): Array<{ body: string; date: number }> {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  return [
    {
      body: 'Rs.450.00 debited from A/c XX1234 on UPI to merchant@okaxis. Avl Bal Rs.12,340.50',
      date: now - day * 1,
    },
    {
      body: 'INR 1,299.00 spent on your Credit Card XX9988 at AMAZON. Avl Bal INR 45,000',
      date: now - day * 2,
    },
    {
      body: 'Rs.85.00 debited via Debit Card for purchase at Starbucks. Available Balance Rs.11,200',
      date: now - day * 3,
    },
    {
      body: 'Your electricity bill of Rs.1,240 will be paid. Txn of Rs.1240 debited for bill payment.',
      date: now - day * 5,
    },
    {
      body: 'UPI payment of Rs.2,500 sent to rahul@paytm. Ref UPI123456789',
      date: now - day * 7,
    },
    {
      body: 'Rs.5,000 invested via Zerodha Kite. Fund purchase successful.',
      date: now - day * 10,
    },
    {
      body: 'OTP 482913 for Rs.999 purchase. Do not share.',
      date: now - day * 2,
    },
    {
      body: 'Rs.200 credited to your account. Available balance Rs.12,540',
      date: now - day * 4,
    },
  ];
}

export function parseDemoInbox(): ExpenseTransaction[] {
  return demoInboxMessages()
    .map(m => parseSmsExpense(m.body, m.date))
    .filter((t): t is ExpenseTransaction => t != null);
}
