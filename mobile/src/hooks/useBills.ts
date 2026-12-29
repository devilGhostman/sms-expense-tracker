import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bill,
  BillOccurrence,
  BillPayment,
  BillSkip,
  MarkBillPaidInput,
  NewBill,
} from '../data/model/types';
import {
  BillsSnapshot,
  addBill,
  editBill,
  getBills,
  markBillPaid,
  removeBill,
  setBillPaused,
  skipBillMonth,
  unmarkBillPaid,
  unskipBillMonth,
} from '../data/repository/expenseRepository';
import {
  billOccurrencesForMonth,
  shiftYearMonth,
  yearMonthKey,
} from '../domain/billSchedule';
import { reconcileRecurringBillReminders } from '../notifications/notificationService';

export type AddBillResult = {
  ok: boolean;
  /** This month's occurrence when the new bill is already overdue. */
  overdue: BillOccurrence | null;
};

/**
 * @param revision Bump when expense data changes (e.g. backup restore) so bills re-load.
 */
export function useBills(revision: number) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [skips, setSkips] = useState<BillSkip[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    yearMonthKey(new Date()),
  );
  const [isMutating, setIsMutating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const apply = useCallback((snapshot: BillsSnapshot) => {
    setBills(snapshot.bills);
    setPayments(snapshot.payments);
    setSkips(snapshot.skips);
    reconcileRecurringBillReminders(
      snapshot.bills,
      snapshot.payments,
      snapshot.skips,
    ).catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    getBills()
      .then(snapshot => {
        if (active) apply(snapshot);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [apply, revision]);

  const occurrences = useMemo(
    () => billOccurrencesForMonth(bills, payments, skips, selectedMonth),
    [bills, payments, selectedMonth, skips],
  );

  const currentMonth = yearMonthKey(new Date());
  const currentMonthOccurrences = useMemo(
    () => billOccurrencesForMonth(bills, payments, skips, currentMonth),
    [bills, currentMonth, payments, skips],
  );

  const mutate = useCallback(
    async (action: () => Promise<BillsSnapshot>, fallback: string) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        apply(await action());
        return true;
      } catch (e) {
        setErrorMessage(e instanceof Error ? e.message : fallback);
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [apply],
  );

  const onAddBill = useCallback(
    async (input: NewBill): Promise<AddBillResult> => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const { snapshot, billId } = await addBill(input);
        apply(snapshot);
        const overdue =
          billOccurrencesForMonth(
            snapshot.bills,
            snapshot.payments,
            snapshot.skips,
            yearMonthKey(new Date()),
          ).find(
            item => item.bill.id === billId && item.status === 'overdue',
          ) ?? null;
        return { ok: true, overdue };
      } catch (e) {
        setErrorMessage(e instanceof Error ? e.message : 'Could not add bill');
        return { ok: false, overdue: null };
      } finally {
        setIsMutating(false);
      }
    },
    [apply],
  );

  const onEditBill = useCallback(
    (id: number, input: NewBill) =>
      mutate(() => editBill(id, input), 'Could not update bill'),
    [mutate],
  );

  const onDeleteBill = useCallback(
    (id: number) => mutate(() => removeBill(id), 'Could not delete bill'),
    [mutate],
  );

  const onTogglePause = useCallback(
    (bill: Bill) =>
      mutate(() => setBillPaused(bill.id, bill.active), 'Could not update bill'),
    [mutate],
  );

  const onMarkPaid = useCallback(
    (input: MarkBillPaidInput) =>
      mutate(() => markBillPaid(input), 'Could not mark bill paid'),
    [mutate],
  );

  const onUnmarkPaid = useCallback(
    (billId: number, yearMonth: string) =>
      mutate(() => unmarkBillPaid(billId, yearMonth), 'Could not undo payment'),
    [mutate],
  );

  const onSkipMonth = useCallback(
    (billId: number, yearMonth: string) =>
      mutate(() => skipBillMonth(billId, yearMonth), 'Could not skip month'),
    [mutate],
  );

  const onUnskipMonth = useCallback(
    (billId: number, yearMonth: string) =>
      mutate(() => unskipBillMonth(billId, yearMonth), 'Could not unskip month'),
    [mutate],
  );

  const onPrevMonth = useCallback(() => {
    setSelectedMonth(month => shiftYearMonth(month, -1));
  }, []);

  const onNextMonth = useCallback(() => {
    setSelectedMonth(month => shiftYearMonth(month, 1));
  }, []);

  const onCurrentMonth = useCallback(() => {
    setSelectedMonth(yearMonthKey(new Date()));
  }, []);

  return {
    bills,
    payments,
    skips,
    selectedMonth,
    occurrences,
    currentMonthOccurrences,
    isMutating,
    errorMessage,
    clearError: () => setErrorMessage(null),
    onAddBill,
    onEditBill,
    onDeleteBill,
    onTogglePause,
    onMarkPaid,
    onUnmarkPaid,
    onSkipMonth,
    onUnskipMonth,
    onPrevMonth,
    onNextMonth,
    onCurrentMonth,
  };
}
