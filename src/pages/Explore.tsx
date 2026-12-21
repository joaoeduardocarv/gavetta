import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Archive, BadgeCheck, Compass, Heart, Loader2, User, Users } from "lucide-react";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { CollectionMosaic, CollectionProgress, CuratedDrawersDialog } from "@/components/CuratedDrawersDialog";
import { ContentDetailDialog } from "@/components/ContentDetailDialog";
import { getAvatarById } from "@/components/AvatarPickerDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCuratedCollections } from "@/hooks/useCuratedCollections";
import { countLabel, useExploreDrawers, type ExploreDrawer, type ExploreSort } from "@/hooks/useDrawerSocial";
import type { Content } from "@/lib/mockData";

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

export default function Explore() {
  const [sort, setSort] = useState<ExploreSort>("popular");
  const explore = useExploreDrawers(sort);
  const { collections, isLoading: collectionsLoading } = useCuratedCollections();
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [openCollectionId, setOpenCollectionId] = useState<string | null>(null);
  const [selectedContent, setSelectedContent] = useState<Content | null>(null);

  const openCollection = (id: string | null) => {
    setOpenCollectionId(id);
    setCollectionsOpen(true);
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <Helmet>
        <title>Explorar · Gavetta</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Header />

      <main className="container mx-auto max-w-lg space-y-8 px-4 py-6">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 font-heading text-2xl font-bold">
            <Compass className="h-6 w-6 text-accent" aria-hidden="true" />
            Explorar
          </h1>
          <p className="text-sm text-muted-foreground">Coleções e gavettas públicas para descobrir o que ver.</p>
        </div>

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
                  onClick={() => openCollection(collection.id)}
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
              Gavettas da comunidade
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
              <p className="mt-1">
                Gavettas públicas com 3 títulos ou mais aparecem aqui.{" "}
                <Link to="/my-drawers" className="text-accent hover:underline">Ver as minhas</Link>
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {(explore.data ?? []).map((drawer) => <ExploreDrawerCard key={drawer.id} drawer={drawer} />)}
            </div>
          )}
        </section>
      </main>

      <CuratedDrawersDialog
        open={collectionsOpen}
        onOpenChange={setCollectionsOpen}
        initialCollectionId={openCollectionId}
        onSelectTitle={setSelectedContent}
      />
      {selectedContent && (
        <ContentDetailDialog
          content={selectedContent}
          open={!!selectedContent}
          onOpenChange={(open) => { if (!open) setSelectedContent(null); }}
        />
      )}
      <BottomNav />
    </div>
  );
}
