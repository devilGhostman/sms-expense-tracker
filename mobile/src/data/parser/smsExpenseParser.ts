import {
  ExpenseTransaction,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
} from '../model/types';

const INCLUDE_KEYWORDS = [
  'debited',
  'debit',
  'spent',
  'paid',
  'payment',
  'purchase',
  'withdrawn',
  'sent',
  'dr',
  'upi',
  'txn',
  'fund',
  'zerodha',
  'kite',
];

const EXCLUSION_KEYWORDS = [
  'credited',
  'credit',
  'received',
  'deposited',
  'refund',
  'cashback',
  'reversed',
  'failed',
  'decline',
  'declined',
  'otp',
  'one time password',
  'one-time password',
  'verification code',
  'do not share',
  'never share',
  'will be debited',
  'fetch',
  'fetched',
  // Credit-card statement / due notices — not completed payments.
  'due',
  'outstanding',
  'overdue',
];

const BALANCE_MARKERS = [
  'avl bal',
  'available bal',
  'available balance',
  'bal:',
  'balance',
];

const AMOUNT_REGEX =
  /(?:rs\.?|inr|₹)\s*(?:dr\.?|cr\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;

const TOTAL_AMOUNT_REGEX =
  /total\s*amt\.?\s*:?\s*(?:inr|rs\.?|₹)?\s*(?:dr\.?|cr\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const TOTAL_AMOUNT_ALT_REGEX =
  /total\s*amount\s*:?\s*(?:inr|rs\.?|₹)?\s*(?:dr\.?|cr\.?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const BILL_SUBCATEGORIES: Array<[string, string]> = [
  ['electricity', 'Electricity'],
  ['postpaid', 'Postpaid'],
  ['gas', 'Gas'],
  ['credit card', 'Credit Card'],
];

function detectMethod(normalizedBody: string): PaymentMethod {
  if (normalizedBody.includes('credit card')) return 'CREDIT_CARD';
  if (normalizedBody.includes('debit card')) return 'DEBIT_CARD';
  if (
    normalizedBody.includes('upi') ||
    normalizedBody.includes('vpa') ||
    normalizedBody.includes('@')
  ) {
    return 'UPI';
  }
  if (normalizedBody.includes('card')) return 'DEBIT_CARD';
  return 'OTHER';
}

function titleFor(method: PaymentMethod): string {
  switch (method) {
    case 'UPI':
      return 'UPI';
    case 'CREDIT_CARD':
      return 'Credit';
    case 'DEBIT_CARD':
      return 'Debit';
    default:
      return 'Other';
  }
}

function investmentTitleFor(normalizedBody: string): string | null {
  if (
    normalizedBody.includes('fund') ||
    normalizedBody.includes('zerodha') ||
    normalizedBody.includes('kite')
  ) {
    return 'Investment';
  }
  return null;
}

function billTitleFor(normalizedBody: string): string | null {
  const hasBillContext =
    normalizedBody.includes('bill') ||
    normalizedBody.includes('recharge') ||
    normalizedBody.includes('utility');
  const subcategory = BILL_SUBCATEGORIES.find(([keyword]) =>
    normalizedBody.includes(keyword),
  )?.[1];

  if (subcategory) return `Bills - ${subcategory}`;
  if (hasBillContext) return 'Bills';
  return null;
}

function hasBillContext(normalizedBody: string): boolean {
  return (
    normalizedBody.includes('bill') ||
    normalizedBody.includes('recharge') ||
    normalizedBody.includes('utility') ||
    BILL_SUBCATEGORIES.some(([keyword]) => normalizedBody.includes(keyword))
  );
}

/** Bill-generated / credit-card statement SMS — show for reminders, not spend. */
export function isGeneratedBillReminderSms(normalizedBody: string): boolean {
  if (normalizedBody.includes('generated') && hasBillContext(normalizedBody)) {
    return true;
  }
  // Axis-style CC statement: "statement for ... Credit Card" + Total amt / Due on
  return (
    normalizedBody.includes('credit card') &&
    normalizedBody.includes('statement') &&
    (normalizedBody.includes('total amt') ||
      normalizedBody.includes('total amount') ||
      normalizedBody.includes('due on') ||
      normalizedBody.includes('min amt'))
  );
}

function parseAmountToken(raw: string): number | null {
  const amount = Number(raw.replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

function extractAmount(
  body: string,
  normalizedBody: string,
): number | null {
  // Prefer statement "Total amt" over "Min amt due".
  const totalMatch =
    body.match(TOTAL_AMOUNT_REGEX) ?? body.match(TOTAL_AMOUNT_ALT_REGEX);
  if (totalMatch?.[1]) {
    const total = parseAmountToken(totalMatch[1]);
    if (total != null) return total;
  }

  const balanceMarkerIndex = BALANCE_MARKERS.map(m => normalizedBody.indexOf(m))
    .filter(i => i >= 0)
    .sort((a, b) => a - b)[0];

  const minAmtIndex = normalizedBody.search(/min(?:imum)?\s*amt/);

  AMOUNT_REGEX.lastIndex = 0;
  let amountMatch: RegExpExecArray | null = null;
  let match: RegExpExecArray | null;
  while ((match = AMOUNT_REGEX.exec(body)) !== null) {
    if (balanceMarkerIndex !== undefined && match.index >= balanceMarkerIndex) {
      continue;
    }
    // Skip the minimum-due amount when a statement lists both total and min.
    if (minAmtIndex >= 0 && match.index >= minAmtIndex) {
      continue;
    }
    amountMatch = match;
    break;
  }
  if (!amountMatch) return null;
  return parseAmountToken(amountMatch[1]);
}

/** Stable id matching the Android Room upsert key: 31 * timestamp + body.hashCode() */
export function smsTransactionId(body: string, timestampMillis: number): number {
  let hash = 0;
  for (let i = 0; i < body.length; i += 1) {
    hash = (hash << 5) - hash + body.charCodeAt(i);
    hash |= 0; // force 32-bit
  }
  return 31 * timestampMillis + hash;
}

function extractAccountTag(body: string, normalizedBody: string): string | null {
  const card = body.match(
    /(?:card|credit card|debit card|cc)\s*(?:ending\s*)?(?:xx|x{2,})?\s*([0-9]{4})\b/i,
  );
  if (card?.[1]) return `XX${card[1]}`;

  const ac = body.match(
    /(?:a\/c|ac|account)\s*(?:no\.?|number)?\s*(?:xx|x{2,})?\s*([0-9]{4})\b/i,
  );
  if (ac?.[1]) return `XX${ac[1]}`;

  const xx = normalizedBody.match(/\bxx([0-9]{4})\b/);
  if (xx?.[1]) return `XX${xx[1]}`;

  return null;
}

function computeParseConfidence(input: {
  amount: number | null;
  method: PaymentMethod;
  hasIncludeKeyword: boolean;
  isGeneratedBill: boolean;
}): number {
  if (input.amount == null) return 0.2;
  let score = 0.55;
  if (input.hasIncludeKeyword) score += 0.2;
  if (input.method !== 'OTHER') score += 0.15;
  if (input.isGeneratedBill) score += 0.05;
  return Math.min(1, Math.round(score * 100) / 100);
}

export function parseSmsExpense(
  body: string,
  timestampMillis: number,
): ExpenseTransaction | null {
  if (!body.trim()) return null;

  const normalizedBody = body.toLowerCase();

  // Fetch/fetched SMS are never expenses (substring "fetch" also covers "fetched").
  if (normalizedBody.includes('fetch')) return null;

  const accountTag = extractAccountTag(body, normalizedBody);
  const hasIncludeKeyword = INCLUDE_KEYWORDS.some(k =>
    normalizedBody.includes(k),
  );

  // Bill-generated SMS: import as Bills so reminders work; spend totals skip them.
  if (isGeneratedBillReminderSms(normalizedBody)) {
    const amount = extractAmount(body, normalizedBody);
    if (amount == null) return null;
    const title = billTitleFor(normalizedBody) ?? 'Bills';
    const method = detectMethod(normalizedBody);
    return {
      id: smsTransactionId(body, timestampMillis),
      amount,
      body,
      timestampMillis,
      method,
      type: 'EXPENSE',
      source: 'SMS',
      title,
      summary: body,
      accountTag,
      parseConfidence: computeParseConfidence({
        amount,
        method,
        hasIncludeKeyword: true,
        isGeneratedBill: true,
      }),
      spendStatus: 'count',
      ignored: false,
    };
  }

  // Other "generated" messages are noise.
  if (normalizedBody.includes('generated')) return null;

  const mentionsCreditCard = normalizedBody.includes('credit card');
  const isCreditCardBillPayment =
    mentionsCreditCard &&
    (/\bpaid\b/.test(normalizedBody) ||
      normalizedBody.includes('payment received') ||
      normalizedBody.includes('payment has been') ||
      normalizedBody.includes('payment was') ||
      normalizedBody.includes('successfully') ||
      (normalizedBody.includes('payment of') &&
        (normalizedBody.includes('towards') ||
          normalizedBody.includes('received') ||
          normalizedBody.includes('made') ||
          normalizedBody.includes('thank') ||
          normalizedBody.includes('successful'))) ||
      (normalizedBody.includes('towards') &&
        normalizedBody.includes('payment')));

  if (!hasIncludeKeyword) return null;

  // Credit-card bill payments often say "payment received/credited" — keep those.
  // Still drop statement "payment due" notices via the due/outstanding exclusions.
  let exclusions = mentionsCreditCard
    ? EXCLUSION_KEYWORDS.filter(k => k !== 'credit')
    : EXCLUSION_KEYWORDS;
  if (isCreditCardBillPayment) {
    exclusions = exclusions.filter(
      k =>
        k !== 'received' &&
        k !== 'credited' &&
        k !== 'due' &&
        k !== 'outstanding' &&
        k !== 'overdue',
    );
  }
  if (exclusions.some(k => normalizedBody.includes(k))) return null;

  const amount = extractAmount(body, normalizedBody);
  if (amount == null) return null;

  const method = detectMethod(normalizedBody);
  const title =
    investmentTitleFor(normalizedBody) ??
    billTitleFor(normalizedBody) ??
    titleFor(method);

  return {
    id: smsTransactionId(body, timestampMillis),
    amount,
    body,
    timestampMillis,
    method,
    type: 'EXPENSE',
    source: 'SMS',
    title,
    summary: body,
    accountTag,
    parseConfidence: computeParseConfidence({
      amount,
      method,
      hasIncludeKeyword,
      isGeneratedBill: false,
    }),
    spendStatus: 'count',
    ignored: false,
  };
}

export function methodShortLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABEL[method];
}
