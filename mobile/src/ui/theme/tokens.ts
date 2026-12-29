import { ColorSchemeName } from 'react-native';
import { PaymentMethod } from '../../data/model/types';

export const methodColor: Record<PaymentMethod, string> = {
  UPI: '#0D9488',
  DEBIT_CARD: '#2563EB',
  CREDIT_CARD: '#D97706',
  OTHER: '#64748B',
};

const spendCategoryColor: Record<string, string> = {
  UPI: '#0D9488',
  Debit: '#2563EB',
  'Debit Card': '#2563EB',
  Credit: '#D97706',
  'Credit Card': '#D97706',
  Bills: '#EAB308',
  'Bills - Electricity': '#EAB308',
  'Bills - Postpaid': '#8B5CF6',
  'Bills - Gas': '#EF4444',
  'Food & Drinks': '#F97316',
  Grocery: '#22C55E',
  Shopping: '#EC4899',
  Housing: '#8B5CF6',
  Transport: '#3B82F6',
  Investment: '#14B8A6',
  Other: '#64748B',
};

export function spendColor(label: string, method: PaymentMethod): string {
  if (spendCategoryColor[label]) return spendCategoryColor[label];
  if (label.startsWith('Bills - ')) return spendCategoryColor.Bills;
  return methodColor[method];
}

const light = {
  primary: '#0F766E',
  primarySoft: '#CCFBF1',
  primaryMuted: '#5EEAD4',
  ink: '#0B1220',
  inkMuted: '#475569',
  inkFaint: '#94A3B8',
  background: '#F0F4F3',
  backgroundAlt: '#E7EEEC',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFA',
  border: '#D7E2DF',
  danger: '#DC2626',
  income: '#059669',
  expense: '#0F766E',
  heroStart: '#0F766E',
  heroEnd: '#134E4A',
  ringTrack: '#E2E8F0',
  overlay: 'rgba(11, 18, 32, 0.45)',
};

const dark = {
  primary: '#2DD4BF',
  primarySoft: '#134E4A',
  primaryMuted: '#14B8A6',
  ink: '#E2E8F0',
  inkMuted: '#94A3B8',
  inkFaint: '#64748B',
  background: '#071018',
  backgroundAlt: '#0C1620',
  surface: '#111B24',
  surfaceElevated: '#162230',
  border: '#243041',
  danger: '#F87171',
  income: '#34D399',
  expense: '#2DD4BF',
  heroStart: '#0F766E',
  heroEnd: '#042F2E',
  ringTrack: '#1E293B',
  overlay: 'rgba(0, 0, 0, 0.55)',
};

export type AppColors = typeof light;

export function getColors(scheme: ColorSchemeName | null | undefined): AppColors {
  return scheme === 'dark' ? dark : light;
}

export const fonts = {
  display: 'System',
  body: 'System',
  mono: 'System',
} as const;

export const categories = [
  { id: 'food', label: 'Food & Drinks', letter: 'F', color: '#F97316' },
  { id: 'grocery', label: 'Grocery', letter: 'G', color: '#22C55E' },
  { id: 'shopping', label: 'Shopping', letter: 'S', color: '#EC4899' },
  { id: 'housing', label: 'Housing', letter: 'H', color: '#8B5CF6' },
  { id: 'transport', label: 'Transport', letter: 'T', color: '#3B82F6' },
  { id: 'investment', label: 'Investment', letter: 'I', color: '#0D9488' },
  { id: 'bills', label: 'Bills', letter: 'B', color: '#EAB308' },
  { id: 'other', label: 'Other', letter: 'O', color: '#64748B' },
] as const;

export const billSubcategories = ['Electricity', 'Postpaid', 'Gas'] as const;
