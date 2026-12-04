import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
export { canRefund, canReactivate } from '../../supabase/functions/_shared/billing/rules';
export const STATUS_LABELS: Record<string,string> = {pending:'Aguardando pagamento',active:'Ativa',past_due:'Pagamento pendente',canceled:'Cancelada',expired:'Acesso encerrado',refunded:'Reembolsada'};
export const METHOD_LABELS: Record<string,string> = {pix:'Pix',pix_automatico:'Pix Automático',credit_card:'Cartão de crédito'};
export const REASONS = [{value:'price',label:'O valor não cabe no meu orçamento'},{value:'not_using',label:'Não estou usando o suficiente'},{value:'missing_features',label:'Senti falta de recursos'},{value:'payment',label:'Tive dificuldade com o pagamento'},{value:'other',label:'Outro motivo'}] as const;
export async function subscriptionAction(action:'cancel'|'refund'|'reactivate'|'manage', body:Record<string,unknown> = {}): Promise<{ok?:boolean;invoiceUrl?:string|null;alreadyRequested?:boolean}> {
 const {data,error} = await supabase.functions.invoke(`billing-${action}`,{body});
 if(error) { let message = 'Não foi possível concluir. Tente novamente.'; if(error instanceof FunctionsHttpError) { const result = await error.context.json().catch(()=>null); if(typeof result?.message === 'string') message = result.message; } throw new Error(message); }
 return data;
}
export function safeInvoiceUrl(raw: unknown): string|null { if(typeof raw !== 'string') return null; try {const u = new URL(raw); return u.protocol === 'https:' && (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com')) ? u.href:null;} catch{return null;} }
