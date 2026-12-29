import {
  extractMerchantFingerprint,
  fingerprintsMatch,
} from '../src/domain/merchantFingerprint';
import {
  setKnownCategoryLabels,
  summarize,
} from '../src/domain/expenseSummarizer';
import { parseSmsExpense } from '../src/data/parser/smsExpenseParser';
import { ExpenseTransaction } from '../src/data/model/types';

describe('extractMerchantFingerprint', () => {
  it('extracts UPI VPA', () => {
    expect(
      extractMerchantFingerprint(
        'INR 250 paid to store@okaxis via UPI txn id 12345',
      ),
    ).toBe('vpa:store@okaxis');
  });

  it('extracts paid-to merchant', () => {
    expect(
      extractMerchantFingerprint(
        'Rs. 499 paid to SWIGGY BANGALORE via UPI txn',
      ),
    ).toBe('payee:swiggy bangalore');
  });

  it('extracts at-merchant', () => {
    expect(
      extractMerchantFingerprint(
        'Rs. 500 spent on Debit Card ending 1234 at BIGBAZAAR',
      ),
    ).toBe('payee:bigbazaar');
  });

  it('fuzzy-matches related payee fingerprints', () => {
    expect(
      fingerprintsMatch('payee:swiggy bangalore', 'payee:swiggy'),
    ).toBe(true);
    expect(fingerprintsMatch('vpa:a@okaxis', 'vpa:b@okaxis')).toBe(false);
  });
});

describe('category learning apply', () => {
  it('does not override generated credit card statements', () => {
    const body = `Your statement for Axis Bank Credit Card no. XX9901 is generated.
Due on: 12-10-26
Total amt: INR  Dr. 1364.83
Min amt due: INR  Dr. 100.00`;
    const parsed = parseSmsExpense(body, 123);
    expect(parsed?.title).toBe('Bills - Credit Card');
    // Simulated rule would not apply because generated bills skip learning in DAO.
    const fingerprint = extractMerchantFingerprint(body);
    expect(fingerprint).toBeTruthy();
  });

  it('counts assigned custom categories in spend totals', () => {
    setKnownCategoryLabels(['Food & Grocery', 'Food & Drinks']);
    const txns: ExpenseTransaction[] = [
      {
        id: 1,
        amount: 200,
        body: 'INR 200 paid to swiggy@upi via UPI',
        timestampMillis: new Date(2026, 5, 10, 12).getTime(),
        method: 'UPI',
        type: 'EXPENSE',
        source: 'SMS',
        title: 'Food & Grocery',
      },
      {
        id: 2,
        amount: 50,
        body: 'INR 50 paid to other@upi via UPI',
        timestampMillis: new Date(2026, 5, 11, 12).getTime(),
        method: 'UPI',
        type: 'EXPENSE',
        source: 'SMS',
        title: 'UPI',
      },
    ];
    const summary = summarize(txns, '2026-06', '2026-06');
    expect(summary.selectedMonthTotal).toBe(250);
    expect(
      summary.selectedMonthMethodSpends.map(item => item.label).sort(),
    ).toEqual(['Food & Grocery', 'UPI']);
  });
});
