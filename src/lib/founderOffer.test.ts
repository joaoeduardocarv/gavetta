import { describe, expect, it } from "vitest";
import { FOUNDER, PRICES, firstYearlyPrice, founderSlotsLeft, renewalDue, renewsByPix } from "../../supabase/functions/_shared/billing/rules";

describe("oferta de fundador", () => {
  it("os 50 primeiros pagam R$ 39,90 no 1º ano; depois, preço cheio", () => {
    expect(firstYearlyPrice(0)).toBe(39.9);
    expect(firstYearlyPrice(49)).toBe(39.9);
    expect(firstYearlyPrice(50)).toBe(PRICES.yearly);
    expect(firstYearlyPrice(80)).toBe(59.9);
  });

  it("conta as vagas restantes", () => {
    expect(founderSlotsLeft(0)).toBe(FOUNDER.slots);
    expect(founderSlotsLeft(47)).toBe(3);
    expect(founderSlotsLeft(60)).toBe(0);
  });

  it("cartão avulso do fundador renova por Pix no 2º ano; cartão recorrente não", () => {
    const base = { plan: "yearly", status: "active", cancel_at_period_end: false };
    expect(renewsByPix({ ...base, payment_method: "credit_card", provider_subscription_id: null })).toBe(true);
    expect(renewsByPix({ ...base, payment_method: "credit_card", provider_subscription_id: "sub_123" })).toBe(false);
    expect(renewsByPix({ ...base, payment_method: "pix" })).toBe(true);
    expect(renewsByPix({ ...base, plan: "monthly", payment_method: "pix_automatico" })).toBe(false);
    const now = Date.parse("2027-12-20T00:00:00Z");
    const end = "2027-12-24T00:00:00Z";
    expect(renewalDue({ ...base, payment_method: "credit_card", provider_subscription_id: null, current_period_end: end }, now)).toBe(true);
    expect(renewalDue({ ...base, payment_method: "credit_card", provider_subscription_id: "sub_1", current_period_end: end }, now)).toBe(false);
  });
});
