import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { sendTemplateEmail } from '../transactional-email-templates/send-email.ts';
import { asaas, loadSubscription, patch, withLock, logAction, type BillingRow, type AsaasList, type AsaasPayment, type AsaasPixQrCode } from './service.ts';
import { renewalDue, PRICES } from './rules.ts';
export async function prepareAnnualRenewal(service: SupabaseClient, sub: BillingRow) {
 return withLock(service,sub.id,async()=>{
 const current = await loadSubscription(service,sub.user_id);
 if(current.id !== sub.id || !renewalDue(current) || !current.current_period_end || !current.provider_customer_id) return;
 const reference = `renewal:${current.id}:${current.current_period_end}`;
 let payment: AsaasPayment | undefined;
 const list = await asaas<AsaasList<AsaasPayment>>(`payments?externalReference=${encodeURIComponent(reference)}&limit=100`);
 payment = list.data?.find((p)=>!p.deleted);
 if(!payment) payment = await asaas<AsaasPayment>('payments',{method:'POST',body:{customer:current.provider_customer_id,billingType:'PIX',value:PRICES.yearly,dueDate:current.current_period_end.slice(0,10),description:'Gavetta+ anual · renovação',externalReference:reference}});
 await patch(service,current.id,{renewal_payment_id:payment.id,renewal_period_end:current.current_period_end,renewal_invoice_url:payment.invoiceUrl});
 if(!['PENDING','OVERDUE'].includes(payment.status)) return;
 const qr = await asaas<AsaasPixQrCode>(`payments/${payment.id}/pixQrCode`);
 const same = current.renewal_payment_id === payment.id;
 await patch(service,current.id,{renewal_pix_payload:qr.payload,renewal_pix_image:qr.encodedImage,renewal_pix_expires_at:qr.expirationDate ? new Date(qr.expirationDate).toISOString() : null});
 if(!same || !current.renewal_notified_at) {
 const {error} = await service.rpc('write_event_notification', {_recipient:current.user_id,_actor:null,_type:'billing_renewal',_title:'Renove seu Gavetta+',_message:'Seu plano anual termina em 7 dias ou menos. Seu Pix de renovação está disponível.',_content:null,_event:null,_key:`billing_renewal:${payment.id}`,_context:{destination:'/conta/assinatura'}}); if(error) throw error;
 await patch(service,current.id,{renewal_notified_at:new Date().toISOString()});
 }
 if(!same || !current.renewal_emailed_at) {
 const {data,error} = await service.auth.admin.getUserById(current.user_id); if(error) throw error;
 if(data.user?.email) { await sendTemplateEmail('renew-gavetta-plus',data.user.email,{templateData:{accessUntil:new Date(current.current_period_end).toLocaleDateString('pt-BR'),pixCode:qr.payload,invoiceUrl:payment.invoiceUrl},idempotencyKey:`renew-gavetta-plus:${payment.id}`}); await patch(service,current.id,{renewal_emailed_at:new Date().toISOString()}); }
 }
 await logAction(service,current,'ANNUAL_PIX_RENEWAL_CREATED',{payment_id:payment.id},payment.id);
 });
}
