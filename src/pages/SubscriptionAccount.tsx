import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, CreditCard, Copy, ExternalLink, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Header } from '@/components/Header';
import { BottomNav } from '@/components/BottomNav';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useIsPremium } from '@/hooks/useIsPremium';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { useGavettaPlusEnabled } from '@/lib/gavettaPlus';
import { canRefund, canReactivate, STATUS_LABELS, METHOD_LABELS, REASONS, subscriptionAction, safeInvoiceUrl } from '@/lib/subscriptionManagement';
const dateLabel = (date:string|null|undefined) => date ? new Date(date).toLocaleDateString('pt-BR') : 'A confirmar';
export default function SubscriptionAccount() {
 const {subscription:sub,isPremium,isLoading} = useIsPremium(); const {enabled,isLoading:flagLoading} = useGavettaPlusEnabled();
 const {user} = useAuth(); const queryClient = useQueryClient(); const {toast} = useToast();
 const [dialog,setDialog] = useState<'cancel'|'refund'|'reactivate'|null>(null); const [reason,setReason] = useState(''); const [detail,setDetail] = useState(''); const [busy,setBusy] = useState(false); const [error,setError] = useState(''); const [invoiceUrl,setInvoiceUrl] = useState<string|null>(null);
 useEffect(()=>{ const onFocus=()=>{if(user) void queryClient.invalidateQueries({queryKey:['premium-status',user.id]});}; window.addEventListener('focus',onFocus); return()=>window.removeEventListener('focus',onFocus); },[user,queryClient]);
 const closeDialog = (open:boolean) => {if(!open && !busy){setDialog(null);setReason('');setDetail('');setError('');}};
 async function perform(action:'cancel'|'refund'|'reactivate'|'manage') {
  setBusy(true);setError('');
  try {const result = await subscriptionAction(action,action === 'cancel' ? {reason,detail}:{}); const url = safeInvoiceUrl(result.invoiceUrl); if(url)setInvoiceUrl(url);
   await queryClient.invalidateQueries({queryKey:['premium-status',user?.id]});
   if(action === 'manage') { if(!url)throw new Error('Nenhuma cobrança para atualizar está disponível agora.'); }
   else { setDialog(null);setReason('');setDetail('');toast({title:action === 'cancel' ? 'Assinatura cancelada' : action === 'refund' ? 'Reembolso solicitado':'Assinatura reativada',description:action === 'refund' ? 'O acesso será encerrado quando o Asaas confirmar o estorno.' : action === 'reactivate' && url ? 'Finalize a autorização do cartão na página do Asaas.' : action === 'reactivate' && sub?.payment_method === 'pix_automatico' ? 'Autorize o Pix Automático usando o QR Code abaixo.':'Seu período já pago foi preservado.'}); }
  } catch(e){setError(e instanceof Error ? e.message:'Tente novamente.');} finally{setBusy(false);}
 }
 if(isLoading || flagLoading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary"/></div>;
 if(!enabled) return <Navigate to="/profile" replace/>;
 const ended = !sub?.current_period_end || Date.parse(sub.current_period_end) <= Date.now();
 const endLabel = sub?.cancel_at_period_end || sub?.payment_method === 'pix' || (sub?.plan === 'yearly' && sub?.payment_method === 'credit_card' && !sub?.provider_subscription_id) || ['canceled','expired','refunded'].includes(sub?.status ?? '') ? 'Fim do acesso' : 'Próxima cobrança';
 const renewal = sub?.renewal_payment_id && sub.renewal_pix_payload && !sub.cancel_at_period_end && sub.status !== 'refunded';
 const url = invoiceUrl ?? safeInvoiceUrl(sub?.payment_invoice_url);
 return <div className="min-h-screen bg-background pb-24"><Helmet><title>Minha assinatura · Gavetta</title><meta name="robots" content="noindex"/></Helmet><Header/>
 <main className="container mx-auto max-w-lg space-y-6 px-4 py-6"><Button asChild variant="ghost" className="-ml-3"><Link to="/profile"><ArrowLeft className="mr-2 h-4 w-4"/>Perfil</Link></Button>
 <header className="space-y-2"><p className="text-sm font-semibold text-primary">Gavetta+</p><h1 className="font-heading text-3xl font-bold">Minha assinatura</h1></header>
 {!sub ? <section className="space-y-4 border-t border-border pt-6"><p className="text-muted-foreground">{isPremium ? 'Seu Gavetta+ está ativo por cortesia. Não há cobranças na sua conta.':'Você ainda não tem uma assinatura.'}</p><Button asChild><Link to="/gavetta-plus">{isPremium ? 'Ver Gavetta+':'Conhecer o Gavetta+'}</Link></Button></section> : <>
 <section className="space-y-5 border-y border-border py-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl font-bold">Plano {sub.plan === 'yearly' ? 'anual':'mensal'}</h2><Badge variant={sub.status === 'past_due' ? 'destructive':'secondary'}>{STATUS_LABELS[sub.status] ?? sub.status}</Badge></div><dl className="space-y-4 text-sm"><div className="flex items-center justify-between gap-3"><dt className="flex items-center gap-2 text-muted-foreground"><CreditCard className="h-4 w-4"/>Pagamento</dt><dd>{METHOD_LABELS[sub.payment_method] ?? sub.payment_method}</dd></div><div className="flex items-center justify-between gap-3"><dt className="flex items-center gap-2 text-muted-foreground"><CalendarDays className="h-4 w-4"/>{endLabel}</dt><dd>{dateLabel(sub.current_period_end)}</dd></div></dl>
 {sub.cancel_at_period_end && !ended && <p className="text-sm text-muted-foreground">Sem novas cobranças. Você pode usar o Gavetta+ até {dateLabel(sub.current_period_end)}.</p>}
 {sub.refund_requested_at && sub.status !== 'refunded' && <p role="status" className="text-sm text-primary">Seu reembolso está em processamento no Asaas.</p>}
 </section>
 {sub.status === 'past_due' && <section className="space-y-3 border-l-2 border-destructive pl-4"><h2 className="font-semibold">Não conseguimos cobrar seu Gavetta+</h2><p className="text-sm text-muted-foreground">Confira sua cobrança e atualize o pagamento com segurança no Asaas.</p><Button variant="outline" onClick={()=>void perform('manage')} disabled={busy}><ExternalLink className="mr-2 h-4 w-4"/>{busy?'Buscando cobrança…':'Atualizar pagamento'}</Button></section>}
 {url && <Button asChild variant="outline" className="w-full"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4"/>Abrir pagamento no Asaas</a></Button>}
 {renewal && <section className="space-y-4 border-l-2 border-accent pl-4"><h2 className="font-heading text-lg font-bold">Renove seu Gavetta+</h2><p className="text-sm text-muted-foreground">Mais um ano por R$ 59,90. O período já pago é preservado.</p>{sub.renewal_pix_image && <img className="mx-auto h-52 w-52 rounded-md bg-card" src={`data:image/png;base64,${sub.renewal_pix_image}`} alt="QR Code Pix de renovação"/>}<Button className="w-full" onClick={async()=>{try{await navigator.clipboard.writeText(sub.renewal_pix_payload ?? '');toast({title:'Código Pix copiado'});}catch{toast({title:'Não foi possível copiar',variant:'destructive'});}}}><Copy className="mr-2 h-4 w-4"/>Copiar código Pix</Button><p className="text-xs text-muted-foreground">Válido até {dateLabel(sub.renewal_pix_expires_at)}. A renovação é opcional.</p>{safeInvoiceUrl(sub.renewal_invoice_url) && <Button asChild variant="link"><a href={safeInvoiceUrl(sub.renewal_invoice_url) ?? ''} target="_blank" rel="noopener noreferrer">Abrir Pix no Asaas</a></Button>}</section>}
 {sub.reactivation_pix_payload && <section className="space-y-4 border-l-2 border-primary pl-4"><h2 className="font-semibold">Autorize novamente o Pix Automático</h2><p className="text-sm text-muted-foreground">Pague R$ 7,90 e autorize a recorrência no seu banco. Seu período atual é preservado; a próxima mensalidade começa depois dele.</p>{sub.reactivation_pix_image && <img className="mx-auto h-52 w-52" src={`data:image/png;base64,${sub.reactivation_pix_image}`} alt="QR Code de reativação do Pix Automático"/>}<Button className="w-full" onClick={async()=>{try{await navigator.clipboard.writeText(sub.reactivation_pix_payload ?? '');toast({title:'Código Pix copiado'});}catch{toast({title:'Não foi possível copiar',variant:'destructive'});}}}><Copy className="mr-2 h-4 w-4"/>Copiar Pix de reativação</Button><p className="text-xs text-muted-foreground">Válido até {dateLabel(sub.reactivation_pix_expires_at)}.</p></section>}
 <section className="space-y-3">{['active','past_due','pending'].includes(sub.status) && !sub.cancel_at_period_end && <Button variant="outline" className="w-full" onClick={()=>setDialog('cancel')}>Cancelar assinatura</Button>}
 {canReactivate(sub.status,sub.current_period_end) && !sub.refund_requested_at && <Button className="w-full" onClick={()=>setDialog('reactivate')}><RefreshCw className="mr-2 h-4 w-4"/>Reativar assinatura</Button>}
 {canRefund(sub.first_paid_at) && sub.status !== 'refunded' && !sub.refund_requested_at && <Button variant="ghost" className="w-full text-destructive" onClick={()=>setDialog('refund')}>Pedir reembolso</Button>}
 {['expired','refunded'].includes(sub.status) && <Button asChild className="w-full"><Link to="/gavetta-plus">Assinar novamente</Link></Button>}
 </section>
 </>}
 {error && !dialog && <p role="alert" className="text-sm text-destructive">{error}</p>}
 <footer className="flex items-start gap-2 border-t border-border pt-5 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0"/><p>Pagamentos protegidos pelo Asaas. O Gavetta não armazena seu CPF nem dados do cartão.</p></footer>
 </main><BottomNav/>
 <Dialog open={!!dialog} onOpenChange={closeDialog}><DialogContent className="z-[60] max-w-md"><DialogHeader><DialogTitle>{dialog === 'cancel' ? 'Cancelar assinatura?' : dialog === 'refund' ? 'Pedir reembolso integral?' : 'Reativar assinatura?'}</DialogTitle><DialogDescription>{dialog === 'cancel' ? `Não haverá novas cobranças. Seu acesso continua até ${dateLabel(sub?.current_period_end)}.` : dialog === 'refund' ? 'O pagamento será estornado pelo Asaas. Quando o reembolso for confirmado, o acesso ao Gavetta+ será encerrado.' : `Você mantém o plano ${sub?.plan === 'yearly' ? 'anual':'mensal'} e os dias já pagos até ${dateLabel(sub?.current_period_end)}. ${sub?.payment_method === 'pix' ? 'A renovação anual continua opcional por Pix.':sub?.payment_method === 'pix_automatico' ? 'Será necessário pagar R$ 7,90 e autorizar novamente no seu banco. A mensalidade paga se soma ao período atual.':'Autorize o novo pagamento na página segura do Asaas.'}`}</DialogDescription></DialogHeader>
 {dialog === 'cancel' && <div className="space-y-4"><div className="space-y-2"><Label htmlFor="cancel-reason">Por que você quer cancelar?</Label><Select value={reason} onValueChange={setReason}><SelectTrigger id="cancel-reason"><SelectValue placeholder="Escolha um motivo"/></SelectTrigger><SelectContent className="z-[70]">{REASONS.map(r=><SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label htmlFor="cancel-detail">Quer contar mais? (opcional)</Label><Textarea id="cancel-detail" maxLength={500} value={detail} onChange={e=>setDetail(e.target.value)}/><p className="text-right text-xs text-muted-foreground">{detail.length}/500</p></div></div>}
 {error && <p role="alert" className="text-sm text-destructive">{error}</p>}<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="outline" disabled={busy} onClick={()=>closeDialog(false)}>Voltar</Button><Button variant={dialog === 'reactivate'?'default':'destructive'} disabled={busy || (dialog === 'cancel' && !reason)} onClick={()=>dialog && void perform(dialog)}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin"/>}{dialog === 'cancel' ? 'Confirmar cancelamento':dialog === 'refund'?'Confirmar reembolso':'Confirmar reativação'}</Button></div>
 </DialogContent></Dialog></div>;
}
