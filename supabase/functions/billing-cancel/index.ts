import { z } from 'npm:zod@3';
import { CANCEL_REASONS } from '../_shared/billing/rules.ts';
import { authenticate, loadSubscription, withLock, cancelAtProvider, patch, logAction, handler, json, BillingError } from '../_shared/billing/service.ts';
const schema = z.object({reason:z.enum(CANCEL_REASONS), detail:z.string().trim().max(500).default('')});
Deno.serve(handler(async req => {
 const {service,user} = await authenticate(req); const parsed = schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success) throw new BillingError(400,'Escolha o motivo e use até 500 caracteres.');
 const sub = await loadSubscription(service,user.id);
 return await withLock(service,sub.id,async()=>{
 const current = await loadSubscription(service,user.id);
 if(!['active','past_due','pending','canceled'].includes(current.status)) throw new BillingError(409,'Esta assinatura não pode ser cancelada.');
 await cancelAtProvider(current);
 await patch(service,sub.id,{status:'canceled',cancel_at_period_end:true});
 await logAction(service,current,'SUBSCRIPTION_CANCEL_REQUESTED',parsed.data,current.provider_subscription_id ?? current.current_period_end ?? current.id);
 return json({ok:true, accessUntil:current.current_period_end});
 });
}));
