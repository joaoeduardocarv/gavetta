import { canRefund } from '../_shared/billing/rules.ts';
import { authenticate, loadSubscription, withLock, cancelAtProvider, asaas, patch, logAction, handler, json, BillingError, type AsaasPayment } from '../_shared/billing/service.ts';
Deno.serve(handler(async req => {
 const {service,user} = await authenticate(req); const sub = await loadSubscription(service,user.id);
 return await withLock(service,sub.id,async()=>{
 const current = await loadSubscription(service,user.id);
 if(current.refund_requested_at || current.status === 'refunded') return json({ok:true,alreadyRequested:true});
 if(!canRefund(current.first_paid_at)) throw new BillingError(403,'O prazo de 7 dias para pedir reembolso terminou.');
 if(!current.provider_payment_id?.startsWith('pay_')) throw new BillingError(409,'Não encontramos um pagamento reembolsável.');
 const payment = await asaas<AsaasPayment>(`payments/${current.provider_payment_id}`);
 const already = ['REFUNDED','REFUND_REQUESTED','REFUND_IN_PROGRESS'].includes(payment.status);
 if(!already && !['RECEIVED','CONFIRMED','RECEIVED_IN_CASH'].includes(payment.status)) throw new BillingError(409,'Este pagamento ainda não está disponível para reembolso.');
 await cancelAtProvider(current);
 if(!already) await asaas(`payments/${payment.id}/refund`,{method:'POST',body:{}});
 const requestedAt = new Date().toISOString();
 await patch(service,sub.id,{refund_requested_at:requestedAt,cancel_at_period_end:true,status:payment.status === 'REFUNDED' ? 'refunded' : 'canceled',...(payment.status === 'REFUNDED' ? {current_period_end:requestedAt} : {})});
 await logAction(service,current,'REFUND_REQUESTED',{payment_id:payment.id},payment.id);
 return json({ok:true});
 });
}));
