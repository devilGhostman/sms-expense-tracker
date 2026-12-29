import { format, parseISO } from 'date-fns';

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return (
    '₹' +
    safe.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatMonth(yearMonth: string): string {
  return format(parseISO(`${yearMonth}-01`), 'MMMM yyyy');
}

export function formatMonthShort(yearMonth: string): string {
  return format(parseISO(`${yearMonth}-01`), 'MMM yyyy');
}

export function formatMonthChip(yearMonth: string): string {
  return format(parseISO(`${yearMonth}-01`), "MMM ''yy");
}

export function formatDayLong(date: string): string {
  return format(parseISO(date), 'EEE, d MMM');
}
