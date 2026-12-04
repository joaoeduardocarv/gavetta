export const REFUND_DAYS = 7;
export const PRICES = { monthly: 7.90, yearly: 59.90 } as const;
export const CANCEL_REASONS = ['price', 'not_using', 'missing_features', 'payment', 'other'] as const;
export function canRefund(firstPaidAt: string | null, now = Date.now()): boolean {
  if (!firstPaidAt) return false;
  const paid = Date.parse(firstPaidAt);
  return Number.isFinite(paid) && now >= paid && now <= paid + REFUND_DAYS * 86400000;
}
export function canReactivate(status: string, end: string | null, now = Date.now()): boolean {
  return status === 'canceled' && !!end && Date.parse(end) > now;
}
export function renewalDue(sub: {plan: string; payment_method: string; status: string; cancel_at_period_end: boolean; current_period_end: string | null}, now = Date.now()): boolean {
  const end = sub.current_period_end ? Date.parse(sub.current_period_end) : NaN;
  return sub.plan === 'yearly' && sub.payment_method === 'pix' && sub.status === 'active' && !sub.cancel_at_period_end && end > now && end <= now + 7 * 86400000;
}
export function nextPeriod(start: string, plan: string): string {
  const date = new Date(start); const day = date.getUTCDate();
  date.setUTCDate(1);
  if (plan === 'yearly') date.setUTCFullYear(date.getUTCFullYear() + 1); else date.setUTCMonth(date.getUTCMonth() + 1);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last)); return date.toISOString();
}
