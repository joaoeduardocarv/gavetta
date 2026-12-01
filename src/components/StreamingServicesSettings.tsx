import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStreamingCatalogue, useStreamingServices } from "@/hooks/useStreamingServices";
import { STREAMING_SERVICES } from "@/lib/streamingServices";
import { getTMDBImageUrl } from "@/lib/tmdb";
import { useToast } from "@/hooks/use-toast";

export function StreamingServicesSettings({ open }: { open: boolean }) {
  const { services, toggle, isLoading, error } = useStreamingServices();
  const catalogue = useStreamingCatalogue(open);
  const { toast } = useToast();
  return <section className="border-t border-border py-3 space-y-3">
    <h3 className="text-sm font-semibold">Meus streamings</h3>
    {isLoading || catalogue.isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Carregando streamings" /> : error || catalogue.error ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar seus streamings. Feche e tente novamente.</p> :
      <div className="grid grid-cols-3 gap-2">
        {STREAMING_SERVICES.map(service => {
          const provider = catalogue.data?.find(p => p.provider_id === service.id);
          const selected = services.some(s => s.provider_id === service.id);
          return <Button key={service.id} variant={selected ? "secondary" : "outline"} aria-pressed={selected} disabled={toggle.isPending || !provider} className="relative h-24 flex-col gap-2 px-1 text-xs whitespace-normal" onClick={() => toggle.mutate({ id: service.id, name: provider?.provider_name || service.label, selected }, { onError: () => toast({ title: "Não foi possível salvar o streaming", variant: "destructive" }) })}>
            {provider && <img src={getTMDBImageUrl(provider.logo_path, "w92")} alt="" className="h-9 w-9 rounded-md object-cover" />}
            <span>{service.label}</span>{selected && <Check className="absolute right-1 top-1 h-3.5 w-3.5 text-primary" />}
          </Button>;
        })}
      </div>}
    <p className="text-[11px] text-muted-foreground">Dados de onde assistir: JustWatch</p>
  </section>;
}