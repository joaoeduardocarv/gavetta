import { authenticate, loadSubscription, asaas, patch, handler, json, type AsaasList, type AsaasPayment } from '../_shared/billing/service.ts';
Deno.serve(handler(async req=>{
 const {service,user} = await authenticate(req); const sub = await loadSubscription(service,user.id);
 let invoiceUrl: string|null = null;
 if(sub.provider_subscription_id?.startsWith('sub_')) { const list = await asaas<AsaasList<AsaasPayment>>(`subscriptions/${sub.provider_subscription_id}/payments?limit=100`); invoiceUrl = list.data?.find((p)=>['OVERDUE','PENDING'].includes(p.status))?.invoiceUrl ?? null; }
 if(!invoiceUrl && sub.provider_payment_id?.startsWith('pay_')) { const p = await asaas<AsaasPayment | null>(`payments/${sub.provider_payment_id}`,{allow404:true}); invoiceUrl = p?.invoiceUrl ?? null; }
 if(invoiceUrl) await patch(service,sub.id,{payment_invoice_url:invoiceUrl});
 return json({invoiceUrl});
}));
