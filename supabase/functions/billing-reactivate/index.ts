import { canReactivate, PRICES } from '../_shared/billing/rules.ts';
import { authenticate, loadSubscription, withLock, asaas, patch, logAction, handler, json, BillingError, type AsaasList, type AsaasPayment, type AsaasPixAuthorization, type AsaasSubscription } from '../_shared/billing/service.ts';
Deno.serve(handler(async req => {
 const {service,user} = await authenticate(req); const sub = await loadSubscription(service,user.id);
 return await withLock(service,sub.id,async()=>{
 const current = await loadSubscription(service,user.id);
 if(!canReactivate(current.status,current.current_period_end) || current.refund_requested_at) throw new BillingError(409,'A reativação não está disponível para esta assinatura.');
 if(!current.provider_customer_id || !current.current_period_end) throw new BillingError(409,'Não encontramos os dados para reativar.');
 if(current.payment_method === 'pix' && current.plan === 'yearly') {
 await patch(service,sub.id,{status:'active',cancel_at_period_end:false,renewal_payment_id:null,renewal_pix_payload:null,renewal_pix_image:null,renewal_notified_at:null,renewal_emailed_at:null});
 await logAction(service,current,'SUBSCRIPTION_REACTIVATED',{method:'pix',plan:current.plan}); return json({ok:true});
 }
 if(current.payment_method === 'pix_automatico') {
 const contractId = `r-${current.id.replace(/-/g,'').slice(0,22)}-${current.current_period_end.slice(0,10).replace(/-/g,'')}`;
 let authorization: AsaasPixAuthorization | undefined; let offset = 0;
 for (;;) {
   const list = await asaas<AsaasList<AsaasPixAuthorization>>(`pix/automatic/authorizations?customerId=${encodeURIComponent(current.provider_customer_id)}&limit=100&offset=${offset}`);
   authorization = list.data?.find((a)=>a.contractId === contractId && !['CANCELLED','CANCELED','REFUSED','EXPIRED'].includes(a.status));
   if(authorization || !list.hasMore) break; offset += 100;
 }
 if(!authorization) authorization = await asaas<AsaasPixAuthorization>('pix/automatic/authorizations',{method:'POST',body:{customerId:current.provider_customer_id,frequency:'MONTHLY',contractId,startDate:current.current_period_end.slice(0,10),value:PRICES.monthly,description:'Gavetta+ mensal · reativação',paymentCreationMode:'SUBSCRIPTION',immediateQrCode:{expirationSeconds:86400,originalValue:PRICES.monthly,description:'Gavetta+ mensal · reativação'}}});
 await patch(service,sub.id,{provider_authorization_id:authorization.id,renewal_period_end:current.current_period_end,reactivation_pix_payload:authorization.payload,reactivation_pix_image:authorization.encodedImage,reactivation_pix_expires_at:authorization.immediateQrCode?.expirationDate ?? null});
 await logAction(service,current,'PIX_REACTIVATION_REQUESTED',{authorization_id:authorization.id,contract_id:contractId},authorization.id);
 return json({ok:true,requiresAuthorization:true});
 }
 if(current.payment_method !== 'credit_card') throw new BillingError(409,'Forma de pagamento não disponível para reativação.');
 const reference = `reactivate:${current.id}:${current.current_period_end}`;
 const list = await asaas<AsaasList<AsaasSubscription>>(`subscriptions?externalReference=${encodeURIComponent(reference)}&limit=100`);
 let provider = list.data?.find((s)=>!s.deleted && s.status === 'ACTIVE');
 if(!provider) provider = await asaas<AsaasSubscription>('subscriptions',{method:'POST',body:{customer:current.provider_customer_id,billingType:'CREDIT_CARD',value:PRICES[current.plan],nextDueDate:current.current_period_end.slice(0,10),cycle:current.plan === 'yearly' ? 'YEARLY':'MONTHLY',description:'Gavetta+ · reativação',externalReference:reference}});
 // No card details in this app: buyer must authorize the new subscription on Asaas.
 await patch(service,sub.id,{provider_subscription_id:provider.id,cancel_at_period_end:false,status:'active'});
 const payments = await asaas<AsaasList<AsaasPayment>>(`subscriptions/${provider.id}/payments?limit=100`); const first = payments.data?.find((p)=>p.status === 'PENDING');
 if(first?.invoiceUrl) await patch(service,sub.id,{payment_invoice_url:first.invoiceUrl});
 await logAction(service,current,'SUBSCRIPTION_REACTIVATED',{plan:current.plan,provider_subscription_id:provider.id},provider.id);
 return json({ok:true,invoiceUrl:first?.invoiceUrl ?? null});
 });
}));
