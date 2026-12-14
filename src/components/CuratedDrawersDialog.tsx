import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Archive, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ContentCard } from "@/components/ContentCard";
import { supabase } from "@/integrations/supabase/client";
import { normalizeStoredContent } from "@/lib/contentNormalizer";
import type { Content } from "@/lib/mockData";
import { useAuth } from "@/hooks/useAuth";

import { useDrawers } from "@/contexts/DrawerContext";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTitle: (content: Content) => void;
}

export function CuratedDrawersDialog({ open, onOpenChange, onSelectTitle }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { user } = useAuth();
  const { refreshDrawers } = useDrawers();
  const navigate = useNavigate();
  const { toast } = useToast();
  const copy = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("copy_curated_drawer", { _drawer_id: selectedId! });
      if (error) throw error;
      await refreshDrawers();
      return data;
    },
    onSuccess: (id) => {
      close(false);
      toast({ title: "Gavetta pronta!", description: "A coleção inteira agora está nas suas gavettas." });
      navigate(`/my-drawers?drawer=${id}`);
    },
    onError: () => toast({ title: "Não conseguimos copiar", description: "Tente novamente. A cópia não cria gavettas duplicadas.", variant: "destructive" }),
  });
  const collections = useQuery({
    queryKey: ["curated-drawers", user?.id],
    enabled: open && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("curated_drawers")
        .select("id,name,description").eq("is_published", true).order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  const items = useQuery({
    queryKey: ["curated-drawer-items", user?.id, selectedId],
    enabled: open && !!selectedId && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("curated_drawer_items")
        .select("id,tmdb_id,media_type,title,poster_url").eq("drawer_id", selectedId!).order("position");
      if (error) throw error;
      return data.map(item => normalizeStoredContent({
        id: `${item.media_type}-${item.tmdb_id}`, type: item.media_type,
        title: item.title, posterUrl: item.poster_url, genres: [], synopsis: "", releaseDate: "",
      }));
    },
  });
  const selected = collections.data?.find(d => d.id === selectedId);
  const close = (value: boolean) => {
    if (!value) { setSelectedId(null); copy.reset(); }
    onOpenChange(value);
  };
  const currentQuery = selectedId ? items : collections;

  return <Dialog open={open} onOpenChange={close}>
    <DialogContent className="z-[60] max-w-lg max-h-[85vh] overflow-y-auto">
      <DialogTitle>{selected?.name ?? "Gavettas especiais"}</DialogTitle>
      <DialogDescription>{selected?.description ?? "Uma seleção pronta para virar sua próxima maratona. Explore os títulos ou copie a gavetta inteira para a sua conta."}</DialogDescription>
      {selectedId && <Button variant="ghost" size="sm" className="justify-start" onClick={() => setSelectedId(null)}>
        <ArrowLeft className="h-4 w-4 mr-2" />Todas as coleções
      </Button>}
      {currentQuery.isLoading && <div role="status" className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /><span className="sr-only">Carregando coleções</span></div>}
      {currentQuery.isError && <div role="alert" className="text-center space-y-3 py-4"><p>Não conseguimos carregar esta coleção.</p><Button variant="outline" onClick={() => currentQuery.refetch()}>Tentar novamente</Button></div>}
      {!selectedId && collections.data?.map(drawer => <button key={drawer.id} type="button"
        className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-accent focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setSelectedId(drawer.id)}>
        <div className="flex items-center gap-2 font-semibold"><Archive className="h-5 w-5 text-accent" />{drawer.name}</div>
        <p className="mt-2 text-sm text-muted-foreground">{drawer.description}</p>
      </button>)}
      {selectedId && <Button disabled={copy.isPending || !items.data?.length} onClick={() => copy.mutate()}>
        {copy.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Archive className="mr-2 h-4 w-4" />}
        {copy.isPending ? "Copiando coleção…" : "Copiar gavetta inteira"}
      </Button>}
      {selectedId && <div className="space-y-3">{items.data?.map(content => <ContentCard key={content.id} content={content} skipProviderRefresh
        onClick={() => { close(false); onSelectTitle(content); }} />)}</div>}
      {!currentQuery.isLoading && !currentQuery.isError && currentQuery.data?.length === 0 && <p className="py-6 text-center text-muted-foreground">Novas coleções em breve.</p>}
      {selectedId && <p className="text-xs text-muted-foreground">Toque em um título para conhecer os detalhes e adicionar à sua gavetta. Cotados não são indicados oficiais.</p>}
    </DialogContent>
  </Dialog>;
}
