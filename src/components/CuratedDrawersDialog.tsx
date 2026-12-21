import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, Archive, BadgeCheck, Bell, BellOff, Check, Copy, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ContentCard } from "@/components/ContentCard";
import { supabase } from "@/integrations/supabase/client";
import { normalizeStoredContent } from "@/lib/contentNormalizer";
import type { Content } from "@/lib/mockData";
import { useDrawers } from "@/contexts/DrawerContext";
import { useToast } from "@/hooks/use-toast";
import { useIsPremium } from "@/hooks/useIsPremium";
import {
  useCollectionPosters,
  useCuratedCollections,
  useFollowCollection,
  type CuratedCollection,
} from "@/hooks/useCuratedCollections";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTitle: (content: Content) => void;
  /** Abre direto numa coleção (ex.: vinda de "Seguindo"). */
  initialCollectionId?: string | null;
}

export function CollectionMosaic({ posters, className }: { posters: string[]; className?: string }) {
  // Com menos de 4 pôsteres, o primeiro ocupa a capa inteira (sem buracos).
  if (posters.length > 0 && posters.length < 4) {
    return (
      <div className={cn("h-16 w-12 shrink-0 overflow-hidden rounded-md bg-muted", className)} aria-hidden="true">
        <img src={posters[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
      </div>
    );
  }
  const cells = [0, 1, 2, 3].map((i) => posters[i]);
  return (
    <div className={cn("grid h-16 w-12 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-md bg-muted", className)} aria-hidden="true">
      {cells.map((src, i) =>
        src ? <img key={i} src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div key={i} className="bg-muted" />,
      )}
    </div>
  );
}

export function CollectionProgress({ watched, total }: { watched: number; total: number }) {
  const pct = total ? Math.round((watched / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <Progress value={pct} className="h-1.5" aria-label={`Você viu ${watched} de ${total}`} />
      <p className="text-xs text-muted-foreground">
        {watched === total && total > 0 ? "Coleção completa! 🎉" : `Você viu ${watched} de ${total}`}
      </p>
    </div>
  );
}

function CollectionCard({ collection, onOpen }: { collection: CuratedCollection; onOpen: () => void }) {
  const posters = collection.items.map((i) => i.posterUrl).filter((p): p is string => !!p);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:border-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      <CollectionMosaic posters={posters} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5 font-semibold">
          <span className="truncate">{collection.name}</span>
          <BadgeCheck className="h-4 w-4 shrink-0 text-accent" aria-label="Coleção oficial do Gavetta" />
        </div>
        {collection.description && <p className="line-clamp-2 text-xs text-muted-foreground">{collection.description}</p>}
        <p className="text-xs text-muted-foreground">
          {collection.items.length} títulos{collection.isFollowing ? " · Seguindo" : ""}
        </p>
        {(collection.isFollowing || collection.watchedCount > 0) && (
          <CollectionProgress watched={collection.watchedCount} total={collection.items.length} />
        )}
      </div>
    </button>
  );
}

export function CuratedDrawersDialog({ open, onOpenChange, onSelectTitle, initialCollectionId = null }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(initialCollectionId);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const { refreshDrawers } = useDrawers();
  const { isPremium } = useIsPremium();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { collections, watchedKeys, isLoading, isError, refetch } = useCuratedCollections(open);
  const follow = useFollowCollection();

  useEffect(() => {
    if (open) setSelectedId(initialCollectionId);
  }, [open, initialCollectionId]);

  const selected = collections.find((c) => c.id === selectedId) ?? null;
  const posters = useCollectionPosters(selected?.items ?? [], open && !!selected);

  const copy = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("copy_curated_drawer", { _drawer_id: selectedId! });
      if (error) throw error;
      await refreshDrawers();
      return data;
    },
    onSuccess: (id) => {
      close(false);
      toast({ title: "Gavetta pronta!", description: "A coleção agora é uma gavetta sua, para editar como quiser." });
      navigate(`/my-drawers?drawer=${id}`);
    },
    onError: () => toast({ title: "Não conseguimos copiar", description: "Tente novamente. A cópia não cria gavettas duplicadas.", variant: "destructive" }),
  });

  const close = (value: boolean) => {
    if (!value) {
      setSelectedId(null);
      setOnlyMissing(false);
      copy.reset();
    }
    onOpenChange(value);
  };

  const items = useMemo(() => {
    if (!selected) return [];
    return selected.items
      .filter((item) => !onlyMissing || !watchedKeys.has(item.key))
      .map((item) =>
        normalizeStoredContent({
          id: item.key,
          type: item.mediaType,
          title: item.title,
          posterUrl: posters[item.key] ?? item.posterUrl,
          genres: [],
          synopsis: "",
          releaseDate: "",
        }),
      );
  }, [selected, onlyMissing, watchedKeys, posters]);

  const toggleFollow = () => {
    if (!selected) return;
    const next = !selected.isFollowing;
    follow.mutate(
      { drawerId: selected.id, follow: next },
      {
        onSuccess: () =>
          toast({
            title: next ? "Seguindo a coleção" : "Você deixou de seguir",
            description: next ? "Ela aparece em Minhas Gavettas, com o seu progresso." : "Seu progresso continua salvo nos Assistidos.",
          }),
        onError: () => toast({ title: "Não foi possível atualizar", description: "Tente novamente.", variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="z-[60] max-h-[85vh] max-w-lg overflow-y-auto">
        <DialogTitle className="flex items-center gap-2">
          {selected ? (
            <>
              {selected.name}
              <BadgeCheck className="h-5 w-5 text-accent" aria-label="Coleção oficial do Gavetta" />
            </>
          ) : (
            "Coleções Gavetta"
          )}
        </DialogTitle>
        <DialogDescription>
          {selected?.description ?? "Seleções do Gavetta para maratonar. Siga uma coleção e acompanhe quanto falta."}
        </DialogDescription>

        {selectedId && (
          <Button variant="ghost" size="sm" className="justify-start" onClick={() => { setSelectedId(null); setOnlyMissing(false); }}>
            <ArrowLeft className="mr-2 h-4 w-4" />Todas as coleções
          </Button>
        )}

        {isLoading && (
          <div role="status" className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="sr-only">Carregando coleções</span>
          </div>
        )}
        {isError && (
          <div role="alert" className="space-y-3 py-4 text-center">
            <p>Não conseguimos carregar as coleções.</p>
            <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
        )}

        {!selected && !isLoading && !isError && (
          <div className="space-y-3">
            {collections.map((c) => <CollectionCard key={c.id} collection={c} onOpen={() => setSelectedId(c.id)} />)}
            {collections.length === 0 && <p className="py-6 text-center text-muted-foreground">Novas coleções em breve.</p>}
          </div>
        )}

        {selected && (
          <div className="space-y-4">
            <CollectionProgress watched={selected.watchedCount} total={selected.items.length} />

            <div className="grid grid-cols-2 gap-2">
              <Button variant={selected.isFollowing ? "secondary" : "default"} onClick={toggleFollow} disabled={follow.isPending}>
                {follow.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : selected.isFollowing ? (
                  <BellOff className="mr-2 h-4 w-4" />
                ) : (
                  <Bell className="mr-2 h-4 w-4" />
                )}
                {selected.isFollowing ? "Seguindo" : "Seguir"}
              </Button>
              {isPremium ? (
                <Button variant="outline" disabled={copy.isPending || !selected.items.length} onClick={() => copy.mutate()}>
                  {copy.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Copy className="mr-2 h-4 w-4" />}
                  {copy.isPending ? "Copiando…" : "Personalizar"}
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link to="/gavetta-plus" onClick={() => close(false)}>
                    <Archive className="mr-2 h-4 w-4" />Personalizar <span className="ml-1 text-xs text-accent">Gavetta+</span>
                  </Link>
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Personalizar cria uma cópia da coleção nas suas gavettas, para editar como quiser.
            </p>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <Label htmlFor="collection-only-missing" className="text-sm">Só o que falta ver</Label>
              <Switch id="collection-only-missing" checked={onlyMissing} onCheckedChange={setOnlyMissing} />
            </div>

            <ol className="space-y-3">
              {items.map((content) => (
                <li key={content.id} className="relative">
                  {watchedKeys.has(content.id) && (
                    <span className="sr-only">Já assistido: </span>
                  )}
                  <ContentCard content={content} skipProviderRefresh onClick={() => { close(false); onSelectTitle(content); }} />
                </li>
              ))}
            </ol>
            {onlyMissing && items.length === 0 && (
              <p className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
                <Check className="h-4 w-4" /> Você já viu tudo desta coleção.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Toque em um título para ver os detalhes e adicionar às suas gavettas.
              {selected.slug === "oscar-2027" && " Cotados não são indicados oficiais."}
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
