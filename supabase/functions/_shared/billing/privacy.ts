/** Retain only operational payment fields, never provider customer/card objects. */
export function safeBillingPayload(body: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of ['id', 'event']) if (typeof body[key] === 'string') result[key] = body[key];
  const fields = ['id', 'subscription', 'subscriptionId', 'customer', 'customerId', 'status', 'externalReference', 'value', 'originalValue', 'paymentDate', 'confirmedDate', 'clientPaymentDate', 'dueDate', 'billingType'];
  for (const key of ['payment', 'subscription', 'pixAutomaticAuthorization', 'authorization']) {
    const value = body[key];
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    result[key] = Object.fromEntries(fields.filter(field => typeof record[field] === 'string' || typeof record[field] === 'number').map(field => [field, record[field]]));
  }
  return result;
}