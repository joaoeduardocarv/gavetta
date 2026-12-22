import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
export class BillingError extends Error { constructor(public status: number, message: string) { super(message); } }
export function json(data: unknown, status = 200) { return new Response(JSON.stringify(data), {status, headers: {...corsHeaders, 'Content-Type': 'application/json'}}); }
export type BillingRow = { id: string; user_id: string; plan: 'monthly'|'yearly'; payment_method: string; status: string; provider_customer_id: string|null; provider_subscription_id: string|null; provider_payment_id: string|null; current_period_end: string|null; first_paid_at: string|null; cancel_at_period_end: boolean; renewal_payment_id: string|null; renewal_period_end: string|null; renewal_pix_payload: string|null; renewal_pix_image: string|null; renewal_pix_expires_at: string|null; renewal_invoice_url: string|null; renewal_notified_at: string|null; renewal_emailed_at: string|null; refund_requested_at: string|null; provider_authorization_id: string|null; reactivation_pix_payload: string|null };
export async function asaas<T = unknown>(path: string, options: {method?: string; body?: unknown; allow404?: boolean} = {}): Promise<T> {
 const key = Deno.env.get('LOVABLE_API_KEY'); const connection = Deno.env.get('ASAAS_CONNECTION_KEY');
 if (!key || !connection) throw new BillingError(503, 'O serviço de pagamentos está indisponível.');
 const res = await fetch(`https://connector-gateway.lovable.dev/asaas/${path}`, {method: options.method ?? 'GET', headers: {Authorization: `Bearer ${key}`, 'X-Connection-Api-Key': connection, 'Content-Type': 'application/json'}, ...(options.body ? {body: JSON.stringify(options.body)} : {}), signal: AbortSignal.timeout(20000)});
 if (res.status === 404 && options.allow404) return null as T;
 if (!res.ok) { await res.text(); console.error(`Asaas request failed [${res.status}]`); throw new BillingError(res.status === 429 ? 429 : 502, 'Não foi possível concluir no Asaas. Aguarde e tente novamente.'); }
 return await res.json();
}
// Formatos mínimos das respostas do Asaas usadas aqui (campos opcionais quando o Asaas pode omitir).
export type AsaasList<T> = { data?: T[]; hasMore?: boolean };
export type AsaasPayment = { id: string; status: string; deleted?: boolean; invoiceUrl?: string | null; value: number; originalValue?: number | null; paymentDate?: string | null; confirmedDate?: string | null };
export type AsaasSubscription = { id: string; status?: string; deleted?: boolean };
export type AsaasPixAuthorization = { id: string; status: string; contractId?: string; payload?: string; encodedImage?: string; immediateQrCode?: { expirationDate?: string | null } };
export type AsaasPixQrCode = { payload: string; encodedImage: string; expirationDate?: string | null };
export function serviceClient() { const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (!url || !key) throw new Error('Billing unavailable'); return createClient(url,key); }
export async function authenticate(req: Request) {
 const auth = req.headers.get('Authorization'); const token = auth?.startsWith('Bearer ') ? auth.slice(7) : null;
 if (!token) throw new BillingError(401,'Faça login para gerenciar sua assinatura.');
 const service = serviceClient(); const {data,error} = await service.auth.getUser(token);
 if (error || !data.user) throw new BillingError(401,'Sua sessão expirou. Entre novamente.');
 return {service,user: data.user};
}
export async function loadSubscription(service: SupabaseClient, userId: string): Promise<BillingRow> {
 const {data,error} = await service.from('subscriptions').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(1).maybeSingle();
 if (error) throw error; if (!data) throw new BillingError(404,'Você não tem uma assinatura para gerenciar.'); return data;
}
export async function patch(service: SupabaseClient, id: string, values: Record<string,unknown>) { const {error} = await service.from('subscriptions').update(values).eq('id',id); if(error) throw error; }
export async function withLock<T>(service: SupabaseClient, id: string, task: () => Promise<T>): Promise<T> {
 const token = crypto.randomUUID(); const {data,error} = await service.rpc('claim_billing_operation',{_id:id,_token:token});
 if (error) throw error; if (!data) throw new BillingError(409,'Uma alteração está em andamento. Aguarde um instante.');
 try { return await task(); } finally { await service.rpc('release_billing_operation',{_id:id,_token:token}); }
}
export async function logAction(service: SupabaseClient, sub: BillingRow, event: string, payload: Record<string,unknown>, key: string = crypto.randomUUID()) {
 const {error} = await service.from('billing_events').upsert({provider:'asaas', provider_event_id:`${event}:${sub.id}:${key}`, event_type:event, payload:{user_id:sub.user_id,subscription_id:sub.id,...payload},processed_at:new Date().toISOString()}, {onConflict:'provider_event_id',ignoreDuplicates:true}); if(error) throw error;
}
export async function cancelAtProvider(sub: BillingRow) {
 const id = sub.provider_subscription_id;
 if (id?.startsWith('sub_')) { const existing = await asaas<AsaasSubscription | null>(`subscriptions/${id}`,{allow404:true}); if (existing && !existing.deleted && existing.status !== 'INACTIVE') await asaas(`subscriptions/${id}`,{method:'DELETE',allow404:true}); }
 if (sub.payment_method === 'pix_automatico') {
   let authorizationId = sub.provider_authorization_id ?? (id && !id.startsWith('sub_') ? id : null);
   if(!authorizationId && id?.startsWith('sub_')) { const list = await asaas<AsaasList<AsaasPixAuthorization>>(`pix/automatic/authorizations?subscriptionId=${encodeURIComponent(id)}&limit=100`); authorizationId = list.data?.find((a)=>['ACTIVE','CREATED','PENDING'].includes(a.status))?.id ?? null; }
   if(authorizationId) { const existing = await asaas<AsaasPixAuthorization | null>(`pix/automatic/authorizations/${authorizationId}`,{allow404:true}); if(existing && !['CANCELLED','CANCELED','EXPIRED','REFUSED'].includes(existing.status)) await asaas(`pix/automatic/authorizations/${authorizationId}`,{method:'DELETE',allow404:true}); }
 }
 if (sub.renewal_payment_id) { const p = await asaas<AsaasPayment | null>(`payments/${sub.renewal_payment_id}`,{allow404:true}); if(p && ['PENDING','OVERDUE'].includes(p.status)) await asaas(`payments/${p.id}`,{method:'DELETE',allow404:true}); }
}
// Call this BEFORE any future auth.admin.deleteUser; a failure must abort deletion.
export async function cancelSubscriptionsBeforeDeletion(service: SupabaseClient, userId: string) {
 const {data,error} = await service.from('subscriptions').select('*').eq('user_id',userId); if(error) throw error;
 for (const sub of data ?? []) await withLock(service,sub.id,async()=>{ await cancelAtProvider(sub); await patch(service,sub.id,{status:'canceled',cancel_at_period_end:true}); await logAction(service,sub,'ACCOUNT_DELETION_CANCELLATION',{}); });
}
export function handler(task: (req: Request) => Promise<Response>) { return async(req: Request) => { if(req.method === 'OPTIONS') return new Response('ok',{headers:corsHeaders}); if(req.method !== 'POST') return json({message:'Método não permitido.'},405); try{return await task(req);}catch(error){ console.error('Billing operation failed',error instanceof BillingError ? error.message : 'internal failure'); return json({message:error instanceof BillingError ? error.message : 'Não foi possível concluir. Tente novamente.'},error instanceof BillingError ? error.status : 500); } }; }
