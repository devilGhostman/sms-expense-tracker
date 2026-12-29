import { parseSmsExpense } from '../src/data/parser/smsExpenseParser';

describe('parseSmsExpense', () => {
  test.each([
    ['A/c XX123 debited by Rs. 1,234.50 on UPI txn. Avl Bal Rs. 9,000.00', 1234.5],
    ['INR 250 paid to STORE via UPI txn id 12345', 250],
    ['A/c XX123 debited by Rs. 4,999.00 at MERCHANT. Avl Bal Rs. 5,001.00', 4999],
  ])('parses valid debit amount from %s', (body, amount) => {
    expect(parseSmsExpense(body, 123)?.amount).toBe(amount);
  });

  test.each([
    'Your account credited by Rs. 500.00',
    'Available balance Rs. 10,000.00 in your account',
    'UPI txn failed for INR 99.00',
    'Payment declined for INR 750 via UPI',
    'Card decline for Rs. 499 at STORE',
    'Debit card used. Available balance Rs. 900.00',
    '123456 is your OTP for txn of Rs. 4,999.00 at MERCHANT. Do not share with anyone.',
    'Use one time password 998877 to complete payment of INR 750 via UPI',
    'Rs. 1200 will be debited from your account for UPI mandate',
    'BBPS fetch request for Rs. 899 electricity bill via UPI',
    'Bill details fetched for INR 450 postpaid recharge txn',
    'Statement generated for A/c XX12 with UPI txn summary Rs. 100',
  ])('rejects non-expense message: %s', body => {
    expect(parseSmsExpense(body, 123)).toBeNull();
  });

  it('imports generated bill SMS for reminders', () => {
    const result = parseSmsExpense(
      'Dear Customer, electricity bill of Rs. 1,450.00 has been generated. Pay via UPI.',
      123,
    );
    expect(result).toMatchObject({
      amount: 1450,
      title: 'Bills - Electricity',
      source: 'SMS',
      type: 'EXPENSE',
    });
  });

  it('imports Axis-style credit card statement for reminders using Total amt', () => {
    const body = `Your statement for Axis Bank Credit Card no. XX9901 is generated.
Due on: 12-10-26
Total amt: INR  Dr. 1364.83
Min amt due: INR  Dr. 100.00
Pay at axis.bank.in/ccpaynow
To view fees & charges: axis.bank.in/kfs
To view/download statement: https://ccm.axis.bank.in/AXISBK/HiY8yQp6`;
    const result = parseSmsExpense(body, 123);
    expect(result).toMatchObject({
      amount: 1364.83,
      title: 'Bills - Credit Card',
      method: 'CREDIT_CARD',
      source: 'SMS',
    });
  });

  test.each([
    ['Rs. 300 paid to shop@upi via UPI', 'UPI'],
    ['Rs. 500 spent on Debit Card ending 1234 at STORE', 'DEBIT_CARD'],
    ['Rs. 2,000 spent on your Credit Card ending 9876 at AIRLINE', 'CREDIT_CARD'],
    ['Rs. 100 debited from A/c XX99 for netbanking transfer txn', 'OTHER'],
  ] as const)('detects payment method for %s', (body, method) => {
    expect(parseSmsExpense(body, 123)?.method).toBe(method);
  });

  test.each([
    ['INR 1200 paid for electricity bill via UPI', 'Bills - Electricity'],
    ['Rs. 799 paid for postpaid recharge via card', 'Bills - Postpaid'],
    ['Rs. 950 debited for gas bill payment txn', 'Bills - Gas'],
    ['INR 5000 paid for mutual fund investment via UPI', 'Investment'],
    ['Rs. 2500 debited for Zerodha Kite order txn', 'Investment'],
    [
      'Payment of Rs. 8,500 towards your Credit Card XX1234 has been received',
      'Bills - Credit Card',
    ],
    [
      'Thank you. Payment of INR 3000 for Credit Card bill was successful via UPI',
      'Bills - Credit Card',
    ],
  ])('assigns title for %s', (body, title) => {
    expect(parseSmsExpense(body, 123)?.title).toBe(title);
  });

  it('rejects credit card payment-due notices', () => {
    expect(
      parseSmsExpense(
        'Your Credit Card XX1234 Total Payment Due is Rs. 12,000.00',
        123,
      ),
    ).toBeNull();
  });
});
