import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useIsPremium } from '@/hooks/useIsPremium';
import { useGavettaPlusEnabled } from '@/lib/gavettaPlus';
import { Button } from '@/components/ui/button';
export function BillingPastDueBanner() {
 const {subscription,isLoading} = useIsPremium(); const {enabled} = useGavettaPlusEnabled();
 if(!enabled || isLoading || subscription?.status !== 'past_due') return null;
 return <aside role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3"><div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 text-sm"><AlertCircle className="h-4 w-4 shrink-0 text-destructive"/><span className="flex-1">Não conseguimos cobrar seu Gavetta+</span><Button variant="link" size="sm" asChild><Link to="/conta/assinatura">Atualizar pagamento</Link></Button></div></aside>;
}
