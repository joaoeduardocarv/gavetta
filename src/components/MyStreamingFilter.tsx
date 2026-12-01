import { Link } from "react-router-dom";
import { Checkbox } from "@/components/ui/checkbox";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { useStreamingServices } from "@/hooks/useStreamingServices";

export function MyStreamingFilter({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const { enabled } = useGavettaPlusEnabled();
  const { isPremium, isLoading } = useIsPremium();
  const { ids } = useStreamingServices();
  if (!enabled || !isPremium || isLoading) return null;
  return <div className="space-y-1 py-2">
    <label className="flex items-center gap-2 text-sm"><Checkbox checked={checked} onCheckedChange={value => onChange(value === true)} aria-label="Disponível nos meus streamings" />Disponível nos meus streamings</label>
    {!ids.length && <p className="text-xs text-muted-foreground">Selecione seus streamings nas preferências de notificações.</p>}
    {checked && <p className="text-[11px] text-muted-foreground">Incluso na assinatura · Dados de onde assistir: JustWatch</p>}
  </div>;
}