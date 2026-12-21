import { useState } from "react";
import { Link } from "react-router-dom";
import { Archive, BadgeCheck, Heart, Loader2, User, Users } from "lucide-react";
import { CollectionMosaic, CollectionProgress } from "@/components/CuratedDrawersDialog";
import { OscarEntryButton } from "@/components/oscar/OscarEntryButton";
import { getAvatarById } from "@/components/AvatarPickerDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCuratedCollections } from "@/hooks/useCuratedCollections";
import { countLabel, useExploreDrawers, type ExploreDrawer, type ExploreSort } from "@/hooks/useDrawerSocial";

export function ExploreDrawerCard({ drawer }: { drawer: ExploreDrawer }) {
  const avatar = getAvatarById(drawer.owner?.avatar_url ?? "");
  return (
    <Link
      to={`/g/${drawer.slug}`}
      className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 transition-all duration-200 hover:border-accent/50 hover:bg-accent/5"
    >
      <CollectionMosaic posters={drawer.posters} />
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="truncate font-heading font-bold text-foreground">{drawer.name}</h3>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Avatar className="h-4 w-4">
            {avatar ? <AvatarImage src={avatar.src} alt="" /> : <AvatarFallback><User className="h-2.5 w-2.5" /></AvatarFallback>}
          </Avatar>
          <span className="truncate">{drawer.is_owner ? "sua gavetta" : `de ${drawer.owner?.username ?? "alguém"}`}</span>
        </p>
        <p className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{countLabel(drawer.item_count, "título", "títulos")}</span>
          <span className="flex items-center gap-1">
            <Heart className={`h-3 w-3 ${drawer.liked ? "fill-destructive text-destructive" : ""}`} aria-hidden="true" />
            {drawer.like_count.toLocaleString("pt-BR")}
            <span className="sr-only">curtidas</span>
          </span>
          <span className="flex items-center gap-1">
            <Users className="h-3 w-3" aria-hidden="true" />
            {drawer.follow_count.toLocaleString("pt-BR")}
            <span className="sr-only">seguidores</span>
          </span>
          {drawer.following && <span className="text-accent">Seguindo</span>}
        </p>
      </div>
    </Link>
  );
}

/**
 * Conteúdo da aba Explorar da tela Gavettas: Coleções Gavetta em destaque e
 * gavettas públicas da comunidade. Quem abre uma coleção é a tela que hospeda.
 */
export function ExploreContent({ onOpenCollection }: { onOpenCollection: (collectionId: string) => void }) {
  const [sort, setSort] = useState<ExploreSort>("popular");
  const explore = useExploreDrawers(sort);
  const { collections, isLoading: collectionsLoading } = useCuratedCollections();

  return (
    <div className="space-y-8">
      <OscarEntryButton className="" />
      <p className="text-sm text-muted-foreground">
        Descubra listas prontas para maratonar. Curta e siga as que você gostar: elas aparecem na aba Seguindo, com o seu progresso.
      </p>

      <section aria-labelledby="explore-collections" className="space-y-3">
        <h2 id="explore-collections" className="flex items-center gap-2 font-heading text-lg font-semibold">
          <BadgeCheck className="h-5 w-5 text-accent" aria-hidden="true" />
          Coleções Gavetta
        </h2>
        {collectionsLoading ? (
          <div className="flex justify-center py-4" role="status">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            <span className="sr-only">Carregando coleções</span>
          </div>
        ) : collections.length === 0 ? (
          <p className="text-sm text-muted-foreground">Novas coleções chegam em breve.</p>
        ) : (
          <div className="space-y-3">
            {collections.map((collection) => (
              <button
                key={collection.id}
                type="button"
                onClick={() => onOpenCollection(collection.id)}
                className="flex w-full items-center gap-3 rounded-lg border border-accent/30 bg-card p-3 text-left transition-all duration-200 hover:border-accent/60 hover:bg-accent/5"
              >
                <CollectionMosaic posters={collection.items.map((i) => i.posterUrl).filter((p): p is string => !!p)} />
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="truncate font-heading font-bold text-foreground">{collection.name}</h3>
                  <CollectionProgress watched={collection.watchedCount} total={collection.items.length} />
                  {collection.isFollowing && <p className="text-xs text-accent">Seguindo</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="explore-drawers" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="explore-drawers" className="flex items-center gap-2 font-heading text-lg font-semibold">
            <Archive className="h-5 w-5 text-accent" aria-hidden="true" />
            Da comunidade
          </h2>
          <Tabs value={sort} onValueChange={(v) => setSort(v === "recent" ? "recent" : "popular")}>
            <TabsList className="h-8">
              <TabsTrigger value="popular" className="text-xs">Populares</TabsTrigger>
              <TabsTrigger value="recent" className="text-xs">Novidades</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {explore.isLoading ? (
          <div className="flex justify-center py-6" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="sr-only">Carregando gavettas</span>
          </div>
        ) : explore.isError ? (
          <div className="space-y-2 py-4 text-center">
            <p className="text-sm text-muted-foreground">Não conseguimos carregar agora.</p>
            <Button variant="outline" size="sm" onClick={() => explore.refetch()}>Tentar novamente</Button>
          </div>
        ) : (explore.data ?? []).length === 0 ? (
          <div className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
            <p>Ainda não há gavettas públicas por aqui.</p>
            <p className="mt-1">Gavettas públicas com 3 títulos ou mais aparecem aqui.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {(explore.data ?? []).map((drawer) => <ExploreDrawerCard key={drawer.id} drawer={drawer} />)}
          </div>
        )}
      </section>
    </div>
  );
}
