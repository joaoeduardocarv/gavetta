import { createHash, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

import { withLock } from "../_shared/billing/service.ts";
import { safeBillingPayload } from "../_shared/billing/privacy.ts";
import { nextPeriod } from "../_shared/billing/rules.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const digest = (v: string) => createHash("sha256").update(v, "utf8").digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

function parsePaymentDate(payment: Record<string, unknown>): Date {
  const candidates = [
    payment.paymentDate,
    payment.confirmedDate,
    payment.clientPaymentDate,
  ];
  for (const raw of candidates) {
    if (typeof raw === "string" && raw.trim()) {
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())
        ? `${raw.trim()}T12:00:00Z`
        : raw.trim();
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return new Date();
}

function addPlanPeriod(start: Date, plan: string): Date {
  const end = new Date(start.getTime());
  if (plan === "yearly") {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  } else {
    end.setUTCMonth(end.getUTCMonth() + 1);
  }
  return end;
}

interface SubRow {
  id: string;
  user_id: string;
  plan: string;
  payment_method: string;
  status: string;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  provider_payment_id: string | null;
  current_period_end: string | null;
  first_paid_at: string | null;
  cancel_at_period_end: boolean;
  provider_authorization_id: string | null;
  reactivation_pix_payload: string | null;
  renewal_period_end: string | null;
}

async function findSubscription(service: SupabaseClient, body: Record<string, unknown>): Promise<SubRow | null> {
  const payment = (body.payment ?? null) as Record<string, unknown> | null;
  const subObj = (body.subscription ?? null) as Record<string, unknown> | null;
  const pixAuth = (body.pixAutomaticAuthorization ?? body.authorization ?? null) as Record<string, unknown> | null;

  if (typeof pixAuth?.id === "string") {
    const {data,error} = await service.from("subscriptions").select("*").eq("provider_authorization_id",pixAuth.id).maybeSingle();
    if(error) throw error; if(data) return data as SubRow;
  }
  const providerSubIds = [
    payment?.subscription,
    subObj?.id,
    pixAuth?.subscriptionId,
    pixAuth?.id,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  for (const subId of providerSubIds) {
    const { data } = await service
      .from("subscriptions")
      .select("*")
      .eq("provider_subscription_id", subId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as SubRow;
  }

  const immediateQr = (pixAuth?.immediateQrCode ?? null) as Record<string, unknown> | null;
  const providerPaymentIds = [
    payment?.id,
    immediateQr?.conciliationIdentifier,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  for (const payId of providerPaymentIds) {
    const { data } = await service
      .from("subscriptions")
      .select("*")
      .eq("provider_payment_id", payId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as SubRow;
    const { data: renewal } = await service.from("subscriptions").select("*").eq("renewal_payment_id", payId).maybeSingle();
    if (renewal) return renewal as SubRow;
  }

  if (String(body.event ?? "").startsWith("SUBSCRIPTION_") || String(body.event ?? "").startsWith("PIX_AUTOMATIC_RECURRING_AUTHORIZATION_")) return null; // Never apply a delayed cancellation of an old subscription to its replacement.

  const externalRefs = [
    payment?.externalReference,
    subObj?.externalReference,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  for (const ref of externalRefs) {
    const parts = /^(?:renewal|reactivate):([0-9a-f-]{36}):/.exec(ref);
    if (parts) { const {data} = await service.from("subscriptions").select("*").eq("id",parts[1]).maybeSingle(); if(data) return data as SubRow; continue; }
    if (!/^[0-9a-f-]{36}$/.test(ref)) continue;
    const { data } = await service
      .from("subscriptions")
      .select("*")
      .eq("user_id", ref)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as SubRow;
  }

  const customerIds = [
    pixAuth?.customerId,
    payment?.customer,
    subObj?.customer,
  ].filter((v): v is string => typeof v === "string" && v.length > 0);

  for (const cid of customerIds) {
    const { data } = await service
      .from("subscriptions")
      .select("*")
      .eq("provider_customer_id", cid)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) return data as SubRow;
  }

  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const expectedToken = Deno.env.get("ASAAS_WEBHOOK_TOKEN") ?? "";
  const receivedToken = req.headers.get("asaas-access-token") ?? "";
  if (!tokensMatch(receivedToken, expectedToken)) {
    return json({ error: "Unauthorized" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof parsed.id !== "string" || !parsed.id.trim() || typeof parsed.event !== "string") return json({ error: "Invalid event" }, 400);
    body = parsed;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const eventType = typeof body.event === "string" ? body.event : "UNKNOWN";
  const eventId =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : `asaas_${eventType}_${Date.now()}`;

  const service = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  // Idempotência: grava o evento com provider_event_id único
  let billingEventId: string;
  const { data: insertedEvent, error: insertErr } = await service
    .from("billing_events")
    .insert({
      provider: "asaas",
      provider_event_id: eventId,
      event_type: eventType,
      payload: safeBillingPayload(body),
    })
    .select("id")
    .single();

  if (insertErr) {
    if (insertErr.code === "23505") {
      const {data:existing} = await service.from("billing_events").select("id,processed_at,error").eq("provider_event_id",eventId).single();
      if(!existing || existing.processed_at || !existing.error) return json({ok:true,duplicate:true},200);
      billingEventId = existing.id;
    } else {
      console.error("Failed inserting billing_events", insertErr.code);
      return json({ ok: true, logged: false }, 200);
    }
  } else {
    billingEventId = insertedEvent.id as string;
  }

  try {
    const sub = await findSubscription(service, body);
    if (!sub) {
      await service
        .from("billing_events")
        .update({ processed_at: new Date().toISOString(), error: null })
        .eq("id", billingEventId);
      return json({ ok: true, ignored: true }, 200);
    }

    await withLock(service, sub.id, async () => {
    const {data:latest,error:readError} = await service.from("subscriptions").select("*").eq("id",sub.id).single();
    if(readError) throw readError;
    Object.assign(sub,latest);
    const payment = (body.payment ?? null) as Record<string, unknown> | null;
    const pixAuth = (body.pixAutomaticAuthorization ?? body.authorization ?? null) as Record<string, unknown> | null;
    const nowIso = new Date().toISOString();

    if (eventType === "PAYMENT_CONFIRMED" || eventType === "PAYMENT_RECEIVED") {
      if (payment?.id === sub.provider_payment_id && sub.first_paid_at && sub.status !== "pending") {
        await service.from("billing_events").update({processed_at:nowIso}).eq("id",billingEventId);
        return json({ok:true, alreadyConfirmed:true});
      }
      const renewal = typeof payment?.externalReference === "string" && payment.externalReference.startsWith(`renewal:${sub.id}:`);
      if (renewal && Math.round(Number(payment?.originalValue ?? payment?.value) * 100) !== 5990) throw new Error("Renewal amount mismatch");
      const paidAt = parsePaymentDate(payment ?? {});
      const extendsPaidPeriod = renewal || !!sub.reactivation_pix_payload || (sub.payment_method === "pix_automatico" && !!sub.renewal_period_end) || (typeof payment?.externalReference === "string" && payment.externalReference.startsWith(`reactivate:${sub.id}:`));
      const periodStart = extendsPaidPeriod && sub.current_period_end && new Date(sub.current_period_end) > paidAt ? new Date(sub.current_period_end) : paidAt;
      const computedEnd = new Date(nextPeriod(periodStart.toISOString(), sub.plan));
      const existingEnd = sub.current_period_end ? new Date(sub.current_period_end) : null;
      const finalEnd =
        existingEnd && !Number.isNaN(existingEnd.getTime()) && existingEnd > computedEnd
          ? existingEnd
          : computedEnd;

      const wasActive = sub.status === "active";

      const { error: updErr } = await service
        .from("subscriptions")
        .update({
          status: sub.cancel_at_period_end ? "canceled" : "active",
          current_period_start: periodStart.toISOString(),
          current_period_end: finalEnd.toISOString(),
          first_paid_at: sub.first_paid_at ?? paidAt.toISOString(),
          cancel_at_period_end: sub.cancel_at_period_end,
          ...(extendsPaidPeriod ? {renewal_period_end:null} : {}),
          ...(renewal ? {renewal_payment_id:null, renewal_pix_payload:null, renewal_pix_image:null, renewal_invoice_url:null, renewal_notified_at:null, renewal_emailed_at:null} : {}),
          provider_payment_id:
            typeof payment?.id === "string" ? payment.id : sub.provider_payment_id,
          provider_subscription_id:
            typeof payment?.subscription === "string"
              ? payment.subscription
              : sub.provider_subscription_id,
        })
        .eq("id", sub.id);
      if (updErr) throw updErr;

      if (!wasActive) {
        await service.from("notifications").insert({
          user_id: sub.user_id,
          type: "billing_activated",
          title: "Bem-vindo ao Gavetta+!",
          message:
            sub.plan === "yearly"
              ? "Sua assinatura anual do Gavetta+ está ativa."
              : "Sua assinatura mensal do Gavetta+ está ativa.",
          event_key: `billing_activated:${sub.id}:${eventId}`,
          context: {
            plan: sub.plan,
            method: sub.payment_method,
            subscription_id: sub.id,
          },
        });
      }

      await service.from("feature_events").insert({
        user_id: sub.user_id,
        feature: "checkout_success",
        metadata: {
          plan: sub.plan,
          method: sub.payment_method,
          subscription_id: sub.id,
          event_id: eventId,
        },
      });
    } else if (eventType === "PAYMENT_OVERDUE") {
      const { error: updErr } = await service
        .from("subscriptions")
        .update({ status: "past_due" })
        .eq("id", sub.id);
      if (updErr) throw updErr;
      if (typeof payment?.invoiceUrl === "string") await service.from("subscriptions").update({payment_invoice_url:payment.invoiceUrl}).eq("id",sub.id);
    } else if (eventType === "PAYMENT_REFUNDED") {
      const { error: updErr } = await service
        .from("subscriptions")
        .update({ status: "refunded", current_period_end: nowIso })
        .eq("id", sub.id);
      if (updErr) throw updErr;
    } else if (eventType === "SUBSCRIPTION_DELETED" || eventType === "SUBSCRIPTION_INACTIVATED") {
      const { error: updErr } = await service
        .from("subscriptions")
        .update({ cancel_at_period_end: true, status: "canceled" })
        .eq("id", sub.id);
      if (updErr) throw updErr;
    } else if (eventType.startsWith("PIX_AUTOMATIC_RECURRING_AUTHORIZATION_")) {
      if (
        eventType === "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_REFUSED" ||
        eventType === "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED" ||
        eventType === "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_EXPIRED"
      ) {
        const patch: Record<string, unknown> = { cancel_at_period_end: true };
        if (sub.status === "pending") {
          patch.status = "canceled";
        }
        const { error: updErr } = await service
          .from("subscriptions")
          .update(patch)
          .eq("id", sub.id);
        if (updErr) throw updErr;
      } else if (
        eventType === "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED" &&
        typeof pixAuth?.subscriptionId === "string" &&
        (sub.reactivation_pix_payload || !sub.provider_subscription_id)
      ) {
        const { error: updErr } = await service
          .from("subscriptions")
          .update({ provider_subscription_id: pixAuth.subscriptionId, provider_authorization_id:pixAuth.id, ...(sub.reactivation_pix_payload ? {cancel_at_period_end:false,status:"active",reactivation_pix_payload:null,reactivation_pix_image:null,reactivation_pix_expires_at:null} : {}) })
          .eq("id", sub.id);
        if (updErr) throw updErr;
      }
    }

    await service
      .from("billing_events")
      .update({ processed_at: new Date().toISOString(), error: null })
      .eq("id", billingEventId);
    });
  } catch (err) {
    const errMsg = "Falha no processamento da cobrança; verificar reconciliação.";
    console.error(`billing-webhook processing error for ${eventId}:`, errMsg);
    await service
      .from("billing_events")
      .update({
        processed_at: null,
        error: errMsg.slice(0, 1000),
      })
      .eq("id", billingEventId);
  }

  return json({ ok: true }, 200);
});