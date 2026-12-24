export const REFUND_DAYS = 7;
export const PRICES = { monthly: 7.90, yearly: 59.90 } as const;
/** Oferta de fundador (aprovada em 24/12/2026): os 50 primeiros assinantes pagam R$ 39,90 no 1º ano do plano anual. */
export const FOUNDER = { slots: 50, yearly: 39.90 } as const;
export function founderSlotsLeft(paidSubscribers: number): number {
  return Math.max(0, FOUNDER.slots - Math.max(0, paidSubscribers));
}
/** Preço da 1ª cobrança do plano anual, dado quantas pessoas já pagaram alguma vez. A renovação é sempre PRICES.yearly. */
export function firstYearlyPrice(paidSubscribers: number): number {
  return founderSlotsLeft(paidSubscribers) > 0 ? FOUNDER.yearly : PRICES.yearly;
}
export const CANCEL_REASONS = ['price', 'not_using', 'missing_features', 'payment', 'other'] as const;
export function canRefund(firstPaidAt: string | null, now = Date.now()): boolean {
  if (!firstPaidAt) return false;
  const paid = Date.parse(firstPaidAt);
  return Number.isFinite(paid) && now >= paid && now <= paid + REFUND_DAYS * 86400000;
}
export function canReactivate(status: string, end: string | null, now = Date.now()): boolean {
  return status === 'canceled' && !!end && Date.parse(end) > now;
}
/** Anual sem cobrança recorrente no Asaas: Pix anual e o cartão avulso do fundador. Esses renovam por Pix, a R$ 59,90. */
export function renewsByPix(sub: {plan: string; payment_method: string; provider_subscription_id?: string | null}): boolean {
  return sub.plan === 'yearly' && (sub.payment_method === 'pix' || (sub.payment_method === 'credit_card' && !sub.provider_subscription_id));
}
export function renewalDue(sub: {plan: string; payment_method: string; status: string; cancel_at_period_end: boolean; current_period_end: string | null; provider_subscription_id?: string | null}, now = Date.now()): boolean {
  const end = sub.current_period_end ? Date.parse(sub.current_period_end) : NaN;
  return renewsByPix(sub) && sub.status === 'active' && !sub.cancel_at_period_end && end > now && end <= now + 7 * 86400000;
}
export function nextPeriod(start: string, plan: string): string {
  const date = new Date(start); const day = date.getUTCDate();
  date.setUTCDate(1);
  if (plan === 'yearly') date.setUTCFullYear(date.getUTCFullYear() + 1); else date.setUTCMonth(date.getUTCMonth() + 1);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last)); return date.toISOString();
}
