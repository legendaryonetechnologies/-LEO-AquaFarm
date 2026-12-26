import { format, parseISO, isValid } from 'date-fns';

export function formatCurrency(amount: number, currency: 'INR' | 'USD' = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function formatNumber(value: number, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

export function formatDate(dateStr?: string, fmt: string = 'dd MMM yyyy'): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, fmt);
}

export function formatDateTime(dateTimeStr?: string): string {
  if (!dateTimeStr) return '—';
  const parsed = parseISO(dateTimeStr);
  if (!isValid(parsed)) return dateTimeStr;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateRefId(prefix: string, existingCount: number, existingRefs: string[] = []): string {
  let num = existingCount + 1;
  const year = new Date().getFullYear().toString().slice(-2);
  let candidate = `${prefix}-${year}-${String(num).padStart(3, '0')}`;
  const set = new Set(existingRefs);
  while (set.has(candidate)) {
    num += 1;
    candidate = `${prefix}-${year}-${String(num).padStart(3, '0')}`;
  }
  return candidate;
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function nowLocalDateTimeISO(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm");
}
