import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
import { authenticateCronRequest } from "../_shared/cron-auth.ts";

import { prepareAnnualRenewal } from "../_shared/billing/renewal.ts";
import { nextPeriod } from "../_shared/billing/rules.ts";
import { asaas, patch, withLock, type BillingRow, type AsaasPayment } from "../_shared/billing/service.ts";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/asaas";
const PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function asaasGet<T = Record<string, unknown>>(path: string): Promise<T | null> {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const asaasKey = Deno.env.get("ASAAS_CONNECTION_KEY");
  if (!lovableKey || !asaasKey) {
    throw new Error("Asaas credentials not configured");
  }
  const res = await fetch(`${GATEWAY_URL}/${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": asaasKey,
      "Content-Type": "application/json",
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    await res.text();
    throw new Error(`Asaas request failed [${res.status}]`);
  }
  return (await res.json()) as T;
}

function parseDate(raw: unknown): Date {
  if (typeof raw === "string" && raw.trim()) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) ? `${raw.trim()}T12:00:00Z` : raw.trim();
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function addPlanPeriod(start: Date, plan: string): Date {
  const end = new Date(start.getTime());
  if (plan === "yearly") end.setUTCFullYear(end.getUTCFullYear() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return end;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const service = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const authError = authenticateCronRequest(req);
  if (authError) {
    const match = /^Bearer ([^\s,]+)$/.exec(req.headers.get("authorization") ?? "");
    const token = match?.[1] ?? "";
    const { data: valid } = token
      ? await service.rpc("verify_billing_reconcile_token", { _token: token })
      : { data: false };
    if (!valid) {
      return new Response("Unauthorized", { status: 401, headers: corsHeaders });
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const oneHourAgoIso = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  const stats = {
    canceledExpired: 0,
    pendingChecked: 0,
    pendingUpdated: 0,
    activeChecked: 0,
    activeUpdated: 0,
    errors: 0,
  };

  try {
    // A callback racing a management action is logged for safe replay, not lost.
    const webhookToken = Deno.env.get("ASAAS_WEBHOOK_TOKEN");
    if (webhookToken) {
      const {data:failedEvents,error} = await service.from("billing_events").select("payload").eq("provider","asaas").is("processed_at",null).not("error","is",null).order("created_at").limit(50);
      if(error) throw error;
      for(const event of failedEvents ?? []) {
        const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/billing-webhook`,{method:"POST",headers:{"Content-Type":"application/json","asaas-access-token":webhookToken},body:JSON.stringify(event.payload),signal:AbortSignal.timeout(15000)});
        if(!response.ok) stats.errors++;
      }
    }
    // Renewals use a period-specific external reference and a shared operation lease.
    let cursor = "00000000-0000-0000-0000-000000000000";
    const upcomingEnd = new Date(now.getTime() + 7 * 86400000).toISOString();
    while (true) {
      const { data: rows, error } = await service.from("subscriptions").select("*")
        .eq("plan", "yearly").in("payment_method", ["pix", "credit_card"]).is("provider_subscription_id", null).eq("status", "active")
        .eq("cancel_at_period_end", false).gt("current_period_end", nowIso).lte("current_period_end", upcomingEnd)
        .gt("id", cursor).order("id").limit(50);
      if (error) throw error;
      for (const sub of rows ?? []) { try { await prepareAnnualRenewal(service, sub as BillingRow); } catch (e) { stats.errors++; console.error("Annual renewal failed", sub.id); } }
      if (!rows?.length || rows.length < 50) break;
      cursor = rows[rows.length - 1].id;
    }
    // Catch a lost renewal webhook, including a payment after the old access expired.
    const { data: renewalRows, error: renewalError } = await service.from("subscriptions").select("*")
      .not("renewal_payment_id", "is", null).in("status", ["active", "expired", "canceled"]).limit(100);
    if (renewalError) throw renewalError;
    for (const sub of renewalRows ?? []) {
      try {
        await withLock(service,sub.id,async()=>{
        const {data:latest,error} = await service.from("subscriptions").select("*").eq("id",sub.id).single();
        if(error) throw error;
        if(!latest.renewal_payment_id) return;
        Object.assign(sub,latest);
        const payment = await asaas<AsaasPayment | null>(`payments/${sub.renewal_payment_id}`, { allow404: true });
        if (payment && PAID_STATUSES.has(payment.status) && Math.round((payment.originalValue ?? payment.value) * 100) === 5990) {
          const paidAt = parseDate(payment.paymentDate ?? payment.confirmedDate ?? nowIso).toISOString();
          const start = sub.current_period_end && sub.current_period_end > paidAt ? sub.current_period_end : paidAt;
          await patch(service, sub.id, {status:sub.cancel_at_period_end ? "canceled":"active", current_period_start:start, current_period_end:nextPeriod(start,"yearly"), provider_payment_id:payment.id, renewal_payment_id:null, renewal_pix_payload:null, renewal_pix_image:null, renewal_invoice_url:null, renewal_notified_at:null, renewal_emailed_at:null});
        }
        });
      } catch (e) { stats.errors++; console.error("Renewal confirmation failed", sub.id); }
    }
    // 1. Marca como 'expired' as 'canceled' cujo período já acabou
    const { data: expiredCanceled } = await service
      .from("subscriptions")
      .update({ status: "expired" })
      .eq("status", "canceled")
      .not("current_period_end", "is", null)
      .lte("current_period_end", nowIso)
      .select("id");
    stats.canceledExpired = expiredCanceled?.length ?? 0;

    // 2. Consulta 'pending' com mais de 1 hora
    const { data: pendingRows } = await service
      .from("subscriptions")
      .select("id, user_id, plan, payment_method, status, provider_subscription_id, provider_payment_id, first_paid_at, created_at")
      .eq("status", "pending")
      .lt("created_at", oneHourAgoIso)
      .order("created_at", { ascending: true })
      .limit(50);

    for (const sub of pendingRows ?? []) {
      stats.pendingChecked++;
      try {
        let payment: Record<string, unknown> | null = null;
        if (sub.provider_payment_id && sub.provider_payment_id.startsWith("pay_")) {
          payment = await asaasGet<Record<string, unknown>>(`payments/${sub.provider_payment_id}`);
        } else if (sub.provider_subscription_id && sub.provider_subscription_id.startsWith("sub_")) {
          const list = await asaasGet<{ data?: Array<Record<string, unknown>> }>(
            `subscriptions/${sub.provider_subscription_id}/payments?limit=1`,
          );
          payment = list?.data?.[0] ?? null;
        } else {
          const list = await asaasGet<{ data?: Array<Record<string, unknown>> }>(
            `payments?externalReference=${encodeURIComponent(sub.user_id)}&limit=1`,
          );
          payment = list?.data?.[0] ?? null;
        }

        const payStatus = typeof payment?.status === "string" ? payment.status : null;
        if (payStatus && PAID_STATUSES.has(payStatus)) {
          const paidAt = parseDate(payment?.paymentDate ?? payment?.confirmedDate ?? nowIso);
          const periodEnd = addPlanPeriod(paidAt, sub.plan);
          await service
            .from("subscriptions")
            .update({
              status: "active",
              current_period_start: paidAt.toISOString(),
              current_period_end: periodEnd.toISOString(),
              first_paid_at: sub.first_paid_at ?? paidAt.toISOString(),
              provider_payment_id: typeof payment?.id === "string" ? payment.id : sub.provider_payment_id,
            })
            .eq("id", sub.id).eq("status", "pending");

          await service.from("notifications").insert({
            user_id: sub.user_id,
            type: "billing_activated",
            title: "Bem-vindo ao Gavetta+!",
            message:
              sub.plan === "yearly"
                ? "Sua assinatura anual do Gavetta+ está ativa."
                : "Sua assinatura mensal do Gavetta+ está ativa.",
            event_key: `billing_reconcile_activated:${sub.id}`,
            context: { plan: sub.plan, method: sub.payment_method, subscription_id: sub.id },
          });

          await service.from("feature_events").insert({
            user_id: sub.user_id,
            feature: "checkout_success",
            metadata: { plan: sub.plan, method: sub.payment_method, subscription_id: sub.id, source: "reconcile" },
          });
          stats.pendingUpdated++;
        } else if (payStatus === "REFUNDED") {
          await service.from("subscriptions").update({ status: "refunded", current_period_end: nowIso }).eq("id", sub.id).eq("status", "pending");
          stats.pendingUpdated++;
        } else if (payStatus === "OVERDUE") {
          await service.from("subscriptions").update({ status: "past_due" }).eq("id", sub.id).eq("status", "pending");
          stats.pendingUpdated++;
        } else if (new Date(sub.created_at).getTime() < sevenDaysAgoMs) {
          await service.from("subscriptions").update({ status: "expired" }).eq("id", sub.id).eq("status", "pending");
          stats.pendingUpdated++;
        }
      } catch (e) {
        stats.errors++;
        console.error("billing-reconcile pending error:", sub.id);
      }
    }

    // 3. Consulta 'active' com período vencido
    const { data: activeExpiredRows } = await service
      .from("subscriptions")
      .select("id, user_id, plan, payment_method, status, provider_subscription_id, provider_payment_id, current_period_end")
      .eq("status", "active")
      .not("current_period_end", "is", null)
      .lte("current_period_end", nowIso)
      .limit(50);

    for (const sub of activeExpiredRows ?? []) {
      stats.activeChecked++;
      try {
        if (!sub.provider_subscription_id || !sub.provider_subscription_id.startsWith("sub_")) {
          // Cobrança avulsa (ex.: anual Pix) vencida
          await service.from("subscriptions").update({ status: "expired" }).eq("id", sub.id).eq("status", "active");
          stats.activeUpdated++;
          continue;
        }

        const list = await asaasGet<{ data?: Array<Record<string, unknown>> }>(
          `subscriptions/${sub.provider_subscription_id}/payments?limit=3`,
        );
        const payments = list?.data ?? [];
        const newestPaid = payments.find(
          (p) => typeof p.status === "string" && PAID_STATUSES.has(p.status),
        );
        const newestOverdue = payments.find((p) => p.status === "OVERDUE");

        if (newestPaid) {
          const paidAt = parseDate(newestPaid.paymentDate ?? newestPaid.confirmedDate ?? nowIso);
          const newEnd = addPlanPeriod(paidAt, sub.plan);
          const currentEnd = sub.current_period_end ? new Date(sub.current_period_end) : new Date(0);
          if (newEnd > currentEnd) {
            await service
              .from("subscriptions")
              .update({
                current_period_start: paidAt.toISOString(),
                current_period_end: newEnd.toISOString(),
                provider_payment_id:
                  typeof newestPaid.id === "string" ? newestPaid.id : sub.provider_payment_id,
              })
              .eq("id", sub.id).eq("status", "active");
            stats.activeUpdated++;
            continue;
          }
        }

        if (newestOverdue) {
          await service.from("subscriptions").update({ status: "past_due" }).eq("id", sub.id).eq("status", "active");
          stats.activeUpdated++;
        } else {
          await service.from("subscriptions").update({ status: "expired" }).eq("id", sub.id).eq("status", "active");
          stats.activeUpdated++;
        }
      } catch (e) {
        stats.errors++;
        console.error("billing-reconcile active error:", sub.id);
      }
    }

    return json({ ok: true, stats }, 200);
  } catch (err) {
    console.error("billing-reconcile fatal error");
    return json({ ok: false, error: "Falha na reconciliação de cobranças." }, 500);
  }
});