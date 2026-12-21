import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";

import { ContentDetailDialog } from "@/components/ContentDetailDialog";
import { CreateDrawerDialog } from "@/components/CreateDrawerDialog";
import { CustomDrawerCreateAction } from "@/components/CustomDrawerCreateAction";
import { ShareDrawerDialog } from "@/components/ShareDrawerDialog";
import { ManageMembersDialog } from "@/components/ManageMembersDialog";
import { CuratedDrawersDialog, CollectionMosaic, CollectionProgress } from "@/components/CuratedDrawersDialog";
import { titleKey, useCuratedCollections } from "@/hooks/useCuratedCollections";
import { useFollowedDrawers } from "@/hooks/useDrawerSocial";
import { ExploreContent } from "@/components/ExploreContent";
import { toDrawersTab, type DrawersTab } from "@/lib/drawersTab";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { drawerRuleMessage, drawerVisibilityOption, type DrawerVisibility } from "@/lib/drawerVisibility";
import { Content } from "@/lib/mockData";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Play, Eye, CheckCircle, Star, Heart, Bookmark, Clock, Sparkles, Loader2, Users, Share2, Settings, X, BadgeCheck, Bell, Compass, type LucideIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useDrawers } from "@/contexts/DrawerContext";
import { useSharedDrawers } from "@/hooks/useSharedDrawers";
import { 
  getMovieDetails, 
  getTVDetails, 
  getMovieCredits, 
  getTVCredits,
  getMovieWatchProviders, 
  getTVWatchProviders, 
  extractStreamingNames, 
  getTMDBImageUrl 
} from "@/lib/tmdb";
import { extractTmdbInfoFromId } from "@/lib/contentNormalizer";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { SortableContentCard } from "@/components/SortableContentCard";
import { MyStreamingFilter } from "@/components/MyStreamingFilter";
import { useMyStreamingFilter } from "@/hooks/useStreamingServices";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";

interface Drawer {
  id: string;
  name: string;
  icon: LucideIcon;
  color: string;
}

const defaultDrawers: Drawer[] = [
  {
    id: "to-watch",
    name: "Para Assistir",
    icon: Play,
    color: "text-blue-500",
  },
  {
    id: "watching",
    name: "Assistindo",
    icon: Eye,
    color: "text-yellow-500",
  },
  {
    id: "watched",
    name: "Assistidos",
    icon: CheckCircle,
    color: "text-green-500",
  },
];

const iconMap: Record<string, LucideIcon> = {
  Play,
  Eye,
  CheckCircle,
  Star,
  Heart,
  Bookmark,
  Clock,
  Sparkles,
};

/** Aviso único das abas Seguindo e Explorar para quem já usava o app. */
const NEWS_KEY = "gavetta:novidade-explorar-seguir";

export default function MyDrawers() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = toDrawersTab(searchParams.get("aba"));
  const setTab = (next: DrawersTab) => {
    setSearchParams(next === "minhas" ? {} : { aba: next }, { replace: true });
    window.scrollTo({ top: 0 });
  };
  const [showNews, setShowNews] = useState(() => {
    try { return localStorage.getItem(NEWS_KEY) !== "1"; } catch { return false; }
  });
  const dismissNews = () => {
    setShowNews(false);
    try { localStorage.setItem(NEWS_KEY, "1"); } catch { /* armazenamento indisponível */ }
  };
  const { customDrawers, addCustomDrawer, getDrawerContents, reorderDrawerContents, refreshDrawers, isLoading } = useDrawers();
  const { collections, watchedKeys } = useCuratedCollections();
  const followedCollections = collections.filter((c) => c.isFollowing);
  const { data: followedDrawers = [] } = useFollowedDrawers();
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [openCollectionId, setOpenCollectionId] = useState<string | null>(null);
  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const { sharedDrawers, isLoading: sharedLoading, getSharedDrawerContents } = useSharedDrawers();
  
  const [selectedContent, setSelectedContent] = useState<Content | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedDrawer, setSelectedDrawer] = useState<string | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [shareDrawerId, setShareDrawerId] = useState<string | null>(null);
  const [shareDrawerName, setShareDrawerName] = useState("");
  const [isSharedDrawerSelected, setIsSharedDrawerSelected] = useState(false);
  const [sharedDrawerContent, setSharedDrawerContent] = useState<Content[]>([]);
  const [manageMembersDrawerId, setManageMembersDrawerId] = useState<string | null>(null);
  const [manageMembersDrawerName, setManageMembersDrawerName] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterProvider, setFilterProvider] = useState<string>("all");
  const [filterGenre, setFilterGenre] = useState<string>("all");
  const [myStreamingsOnly, setMyStreamingsOnly] = useState(false);
  const { isPremium, isLoading: premiumLoading } = useIsPremium();
  const { enabled: plusEnabled } = useGavettaPlusEnabled();
  const filteringMyStreamings = myStreamingsOnly && isPremium && plusEnabled;

  // Reset filters when changing drawers
  useEffect(() => {
    setFilterType("all");
    setFilterProvider("all");
    setFilterGenre("all");
    setMyStreamingsOnly(false);
  }, [selectedDrawer]);
  const handleCardClick = async (content: Content) => {
    setIsLoadingDetails(true);
    
    try {
      // Extrair o ID numérico do TMDB do content.id (suporta tmdb-movie-123, movie-123, tmdb-tv-123, tv-123)
      const parsedId = extractTmdbInfoFromId(content.id);

      if (parsedId) {
        const { mediaType, tmdbId: numericId } = parsedId;

        if (mediaType === 'movie') {
          const [details, creditsData, providers] = await Promise.all([
            getMovieDetails(numericId),
            getMovieCredits(numericId),
            getMovieWatchProviders(numericId)
          ]);
          
          const director = creditsData.crew.find(c => c.job === 'Director');
          const enrichedContent: Content = {
            id: content.id,
            type: 'movie',
            title: details.title,
            originalTitle: (details as unknown as { original_title?: string }).original_title || details.title,
            releaseDate: details.release_date,
            synopsis: details.overview,
            posterUrl: getTMDBImageUrl(details.poster_path),
            backdropUrl: details.backdrop_path ? getTMDBImageUrl(details.backdrop_path, 'original') : undefined,
            genres: details.genres.map(g => g.name),
            director: director?.name,
            cast: creditsData.cast.slice(0, 10).map(c => c.name),
            availableOn: extractStreamingNames(providers),
            rating: Math.round(details.vote_average * 10) / 10,
            isInTheaters: details.isInTheaters,
          };
          
          setSelectedContent(enrichedContent);
        } else {
          const [details, creditsData, providers] = await Promise.all([
            getTVDetails(numericId),
            getTVCredits(numericId),
            getTVWatchProviders(numericId)
          ]);
          
          const enrichedContent: Content = {
            id: content.id,
            type: 'series',
            title: details.name,
            originalTitle: (details as unknown as { original_name?: string }).original_name || details.name,
            releaseDate: details.first_air_date,
            synopsis: details.overview,
            posterUrl: getTMDBImageUrl(details.poster_path),
            backdropUrl: details.backdrop_path ? getTMDBImageUrl(details.backdrop_path, 'original') : undefined,
            genres: details.genres.map(g => g.name),
            director: details.created_by?.[0]?.name,
            cast: creditsData.cast.slice(0, 10).map(c => c.name),
            availableOn: extractStreamingNames(providers),
            rating: Math.round(details.vote_average * 10) / 10,
          };
          
          setSelectedContent(enrichedContent);
        }
      } else {
        // Fallback para conteúdo sem ID do TMDB
        setSelectedContent(content);
      }
      
      setIsDialogOpen(true);
    } catch (error) {
      console.error('Error fetching content details:', error);
      // Em caso de erro, usar o conteúdo armazenado
      setSelectedContent(content);
      setIsDialogOpen(true);
      toast({
        title: "Aviso",
        description: "Algumas informações podem estar incompletas.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleContentChange = (newContent: Content) => {
    setSelectedContent(newContent);
    setIsDialogOpen(true);
  };

  const handleSelectDrawer = (drawerId: string) => {
    setSelectedDrawer(drawerId);
    setIsSharedDrawerSelected(false);
  };

  const handleSelectSharedDrawer = async (drawerId: string) => {
    setSelectedDrawer(drawerId);
    setIsSharedDrawerSelected(true);
    setIsLoadingDetails(true);
    try {
      const contents = await getSharedDrawerContents(drawerId);
      setSharedDrawerContent(contents);
    } catch (error) {
      console.error("Error fetching shared drawer contents:", error);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  useEffect(() => {
    const id = searchParams.get("drawer");
    if (!id) return;
    if (sharedDrawers.some(d => d.drawerId === id)) void handleSelectSharedDrawer(id);
    else if (customDrawers.some(d => d.id === id) || defaultDrawers.some(d => d.id === id)) { setSelectedDrawer(id); setIsSharedDrawerSelected(false); }
  }, [searchParams, sharedDrawers, customDrawers]);

  const handleCreateDrawer = async (drawer: { name: string; icon: string; color: string; contentIds: string[]; sharedWithFriends?: string[]; visibility: DrawerVisibility }) => {
    try {
      const newDrawer = await addCustomDrawer({
        name: drawer.name,
        icon: drawer.icon,
        color: drawer.color,
        visibility: drawer.visibility,
      });

      // Send invites if shared
      if (drawer.sharedWithFriends && drawer.sharedWithFriends.length > 0 && newDrawer?.id) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          for (const friendId of drawer.sharedWithFriends) {
            const { error: inviteError } = await supabase.from("shared_drawer_members").insert({
              drawer_id: newDrawer.id,
              user_id: friendId,
              invited_by: user.id,
              status: "pending",
            });
            if (inviteError) throw inviteError;


          }
        }
      }
      
      toast({
        title: "Gavetta criada!",
        description: drawer.sharedWithFriends?.length
          ? `"${drawer.name}" foi criada e convites enviados!`
          : `"${drawer.name}" foi criada.`,
      });
    } catch (error) {
      toast({
        title: "Erro",
        description: drawerRuleMessage(error, "Não foi possível criar a gavetta."),
        variant: "destructive",
      });
    }
  };

  // Obter contagem de cada gaveta
  const getDrawerCount = (drawerId: string): number => {
    return getDrawerContents(drawerId).length;
  };

  const getSelectedDrawerContent = (): Content[] => {
    if (!selectedDrawer) return [];
    if (isSharedDrawerSelected) return sharedDrawerContent;
    return getDrawerContents(selectedDrawer);
  };

  const allDrawers = [
    ...defaultDrawers,
    ...customDrawers.map(d => ({
      id: d.id,
      name: d.name,
      icon: iconMap[d.icon] || Star,
      color: d.color,
    }))
  ];

  const rawDrawerContent = getSelectedDrawerContent();
  const streamingFilter = useMyStreamingFilter(rawDrawerContent, filteringMyStreamings);

  const BASE_PROVIDERS = ["Netflix", "Disney Plus", "HBO Max", "Prime Video", "Globoplay", "Paramount Plus"];
  const OTHERS_PROVIDERS = new Set([
    "filmicca",
    "apple tv plus",
    "apple tv store",
    "apple tv amazon channel",
    "claro video",
    "google play movies",
  ]);
  const isOtherProvider = (name: string) =>
    OTHERS_PROVIDERS.has(name.trim().toLowerCase());

  const isComingSoon = (c: Content) => {
    const hasRating = typeof c.rating === "number" && c.rating > 0;
    if (hasRating) return false;
    if (!c.releaseDate) return true;
    const releaseTs = new Date(c.releaseDate).getTime();
    return !Number.isNaN(releaseTs) && releaseTs > Date.now();
  };

  const drawerProviders = rawDrawerContent.flatMap((c) => c.availableOn || []);
  const availableProviders = Array.from(
    new Set([...BASE_PROVIDERS, ...drawerProviders].filter((p) => !isOtherProvider(p)))
  ).sort();
  const hasOtherProviders = rawDrawerContent.some((c) => {
    const providers = c.availableOn || [];
    if (providers.length === 0) return true;
    return !providers.some((p) => !isOtherProvider(p));
  });
  const availableGenres = Array.from(
    new Set(rawDrawerContent.flatMap((c) => c.genres || []))
  ).sort();

  const drawerContent = rawDrawerContent.filter((c) => {
    if (filteringMyStreamings && !streamingFilter.matches.has(c.id)) return false;
    if (filterType !== "all" && c.type !== filterType) return false;
    if (filterProvider !== "all") {
      if (filterProvider === "__theaters__") {
        if (!c.isInTheaters) return false;
      } else if (filterProvider === "__coming_soon__") {
        if (!isComingSoon(c)) return false;
      } else if (filterProvider === "__others__") {
        const providers = c.availableOn || [];
        const hasKnown = providers.some((p) => !isOtherProvider(p));
        if (hasKnown) return false;
      
      } else if (!(c.availableOn || []).includes(filterProvider)) {
        return false;
      }
    }
    if (filterGenre !== "all" && !(c.genres || []).includes(filterGenre)) return false;
    return true;
  });

  const hasActiveFilters = filterType !== "all" || filterProvider !== "all" || filterGenre !== "all" || filteringMyStreamings;

  // Só permite reordenar arrastando quando é uma gaveta própria e sem filtros ativos
  const canReorder = Boolean(selectedDrawer) && !isSharedDrawerSelected && !hasActiveFilters;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !selectedDrawer || !canReorder) return;
    const ids = drawerContent.map((c) => c.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    void reorderDrawerContents(selectedDrawer, arrayMove(ids, oldIndex, newIndex));
  };


  return (
    <div className="min-h-screen bg-background pb-20">
      <Helmet>
        <title>Minhas Gavettas · Gavetta</title>
        <meta name="description" content="Suas gavetas de filmes e séries: Para Assistir, Assistindo e Assistidos, mais gavetas personalizadas e compartilhadas." />
        <link rel="canonical" href="https://gavetta.com.br/my-drawers" />
        <meta property="og:title" content="Minhas Gavettas · Gavetta" />
        <meta property="og:description" content="Organize seus filmes e séries em gavetas." />
        <meta property="og:url" content="https://gavetta.com.br/my-drawers" />
        <meta name="robots" content="noindex" />
      </Helmet>
      <Header />
      
      <main className="container mx-auto px-4 py-6 max-w-lg">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-3xl font-bold text-foreground">
            Gavettas
          </h1>
          {(tab === "minhas" || selectedDrawer) && (
            <CustomDrawerCreateAction
              enabled={plusEnabled}
              isPremium={isPremium}
              isLoading={premiumLoading}
              onCreate={() => setIsCreateDialogOpen(true)}
            />
          )}
        </div>

        {!selectedDrawer && (
          <Tabs value={tab} onValueChange={(v) => setTab(toDrawersTab(v))} className="mb-6">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="minhas">Minhas</TabsTrigger>
              <TabsTrigger value="seguindo">Seguindo</TabsTrigger>
              <TabsTrigger value="explorar">Explorar</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : !selectedDrawer ? (
          <div>
          {tab === "seguindo" && (
            <div className="space-y-3">
              {followedCollections.length === 0 && followedDrawers.length === 0 ? (
                <div className="rounded-lg border border-dashed p-5 text-center space-y-3">
                  <p className="font-heading font-semibold text-foreground">Você ainda não segue nada</p>
                  <p className="text-sm text-muted-foreground">
                    Siga Coleções Gavetta, como o MCU, e gavettas públicas de outras pessoas. Elas ficam aqui, com quantos títulos você já assistiu.
                  </p>
                  <Button onClick={() => setTab("explorar")} className="gap-2">
                    <Compass className="h-4 w-4" />Explorar
                  </Button>
                </div>
              ) : (
                <>
                  {followedCollections.map((collection) => (
                    <button
                      key={collection.id}
                      type="button"
                      onClick={() => { setOpenCollectionId(collection.id); setCollectionsOpen(true); }}
                      className="w-full flex items-center gap-3 p-3 bg-card rounded-lg border border-border text-left hover:bg-accent/5 hover:border-accent/50 transition-all duration-200"
                    >
                      <CollectionMosaic posters={collection.items.map((i) => i.posterUrl).filter((p): p is string => !!p)} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <h4 className="font-heading font-bold text-foreground truncate">{collection.name}</h4>
                        <p className="flex items-center gap-1 text-xs text-accent"><BadgeCheck className="h-3 w-3" aria-hidden="true" />Coleção Gavetta</p>
                        <CollectionProgress watched={collection.watchedCount} total={collection.items.length} />
                      </div>
                    </button>
                  ))}
                  {followedDrawers.map((drawer) => {
                    const watched = drawer.items.reduce((n, item) => {
                      const key = titleKey(item.production_id);
                      return key && watchedKeys.has(key) ? n + 1 : n;
                    }, 0);
                    return (
                      <Link
                        key={drawer.id}
                        to={`/g/${drawer.slug}`}
                        className="w-full flex items-center gap-3 p-3 bg-card rounded-lg border border-border text-left hover:bg-accent/5 hover:border-accent/50 transition-all duration-200"
                      >
                        <CollectionMosaic posters={drawer.items.map((i) => i.poster_url).filter((p): p is string => !!p && p.startsWith("http"))} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="font-heading font-bold text-foreground truncate">{drawer.name}</h4>
                          <p className="text-xs text-muted-foreground truncate">de {drawer.owner?.username ?? "alguém"}</p>
                          <CollectionProgress watched={watched} total={drawer.items.length} />
                        </div>
                      </Link>
                    );
                  })}
                  {plusEnabled && !premiumLoading && !isPremium && (
                    <p className="pt-1 text-xs text-muted-foreground">
                      <Bell className="mr-1 inline h-3 w-3" aria-hidden="true" />
                      Com o <Link to="/gavetta-plus" className="text-accent hover:underline">Gavetta+</Link>, você recebe um aviso quando entra título novo no que você segue.
                    </p>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => setTab("explorar")} className="gap-2">
                    <Compass className="h-4 w-4" />Descobrir mais no Explorar
                  </Button>
                </>
              )}
            </div>
          )}
          {tab === "explorar" && (
            <ExploreContent onOpenCollection={(id) => { setOpenCollectionId(id); setCollectionsOpen(true); }} />
          )}
          {tab === "minhas" && (
          <div className="space-y-3">
            {showNews && (
              <div className="relative mb-6 rounded-xl border border-accent/40 bg-accent/5 p-4 pr-10">
                <p className="text-xs font-semibold uppercase tracking-wide text-accent">Novidade</p>
                <p className="mt-1 font-heading font-semibold text-foreground">Explore e siga coleções e gavettas</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Na aba Explorar estão as Coleções Gavetta (como o MCU) e as gavettas públicas da comunidade. Curta, siga e acompanhe o seu progresso na aba Seguindo.
                </p>
                <Button size="sm" className="mt-3 gap-2" onClick={() => { dismissNews(); setTab("explorar"); }}>
                  <Compass className="h-4 w-4" />Ir para o Explorar
                </Button>
                <button
                  type="button"
                  onClick={dismissNews}
                  aria-label="Dispensar novidade"
                  className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <h3 className="font-heading text-lg font-semibold text-foreground mb-4">
              Gavettas Padrão
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              Um conteúdo só pode estar em uma destas gavettas por vez.
            </p>
            
            {defaultDrawers.map((drawer) => {
              const Icon = drawer.icon;
              const count = getDrawerCount(drawer.id);
              return (
                <button
                  key={drawer.id}
                  onClick={() => handleSelectDrawer(drawer.id)}
                  className="w-full flex items-center justify-between p-4 bg-card rounded-lg border border-border hover:bg-accent/5 hover:border-accent/50 transition-all duration-200"
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-6 w-6 ${drawer.color}`} />
                    <div className="text-left">
                      <h4 className="font-heading font-bold text-foreground">
                        {drawer.name}
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        {count} {count === 1 ? 'item' : 'itens'}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary">{count}</Badge>
                </button>
              );
            })}

            {customDrawers.length > 0 && (
              <div className="pt-6">
                <h3 className="font-heading text-lg font-semibold text-foreground mb-4">
                  Gavettas Personalizadas
                </h3>
                <p className="text-xs text-muted-foreground mb-4">
                  Um conteúdo pode estar em várias destas gavettas.
                </p>
                
                {customDrawers.map((drawer) => {
                  const Icon = iconMap[drawer.icon] || Star;
                  const count = getDrawerCount(drawer.id);
                  const visibility = drawerVisibilityOption(drawer.visibility ?? "friends");
                  const VisibilityIcon = visibility.icon;
                  return (
                    <div key={drawer.id} className="flex items-center gap-2 mb-3">
                      <button
                        onClick={() => handleSelectDrawer(drawer.id)}
                        className="flex-1 flex items-center justify-between p-4 bg-card rounded-lg border border-border hover:bg-accent/5 hover:border-accent/50 transition-all duration-200"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className={`h-6 w-6 ${drawer.color}`} />
                          <div className="text-left">
                            <h4 className="font-heading font-bold text-foreground">
                              {drawer.name}
                            </h4>
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              {count} {count === 1 ? 'item' : 'itens'} ·
                              <VisibilityIcon className="h-3 w-3" aria-hidden="true" />
                              {visibility.label}
                            </p>
                          </div>
                        </div>
                        <Badge variant="secondary">{count}</Badge>
                      </button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-10 w-10 shrink-0"
                        title="Gerenciar membros"
                        aria-label={`Gerenciar membros da gaveta ${drawer.name}`}
                        onClick={() => {
                          setManageMembersDrawerId(drawer.id);
                          setManageMembersDrawerName(drawer.name);
                        }}
                      >
                        <Settings className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-10 w-10 shrink-0"
                        title="Compartilhar"
                        aria-label={`Compartilhar gaveta ${drawer.name}`}
                        onClick={() => {
                          setShareDrawerId(drawer.id);
                          setShareDrawerName(drawer.name);
                        }}
                      >
                        <Share2 className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {sharedDrawers.length > 0 && (
              <div className="pt-6">
                <h3 className="font-heading text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Gavettas Compartilhadas
                </h3>
                <p className="text-xs text-muted-foreground mb-4">
                  Gavetas compartilhadas com amigos — ambos podem adicionar conteúdo.
                </p>
                
                {sharedDrawers.map((drawer) => {
                  const Icon = iconMap[drawer.icon] || Star;
                  return (
                    <button
                      key={drawer.id}
                      onClick={() => handleSelectSharedDrawer(drawer.drawerId)}
                      className="w-full flex items-center justify-between p-4 bg-card rounded-lg border border-border hover:bg-accent/5 hover:border-accent/50 transition-all duration-200 mb-3"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`h-6 w-6 ${drawer.color}`} />
                        <div className="text-left">
                          <h4 className="font-heading font-bold text-foreground">
                            {drawer.name}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            de {drawer.ownerUsername}
                          </p>
                        </div>
                      </div>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </button>
                  );
                })}
              </div>
            )}

          </div>
          )}
          </div>
        ) : (
          <div className="space-y-4">
            <Button 
              variant="ghost" 
              onClick={() => setSelectedDrawer(null)}
              className="mb-2"
            >
              ← Voltar
            </Button>
            
            <h3 className="font-heading text-xl font-bold text-foreground mb-4">
              {isSharedDrawerSelected 
                ? sharedDrawers.find(d => d.drawerId === selectedDrawer)?.name
                : allDrawers.find(d => d.id === selectedDrawer)?.name}
              {isSharedDrawerSelected && (
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  (compartilhada)
                </span>
              )}
            </h3>
            {isSharedDrawerSelected && plusEnabled && !premiumLoading && !isPremium && (
              <p className="-mt-2 text-xs text-muted-foreground">
                Gostou de montar gavettas com amigos?{" "}
                <Link to="/gavetta-plus" className="font-medium text-accent underline-offset-2 hover:underline">
                  Crie as suas com o Gavetta+
                </Link>
              </p>
            )}

            {rawDrawerContent.length > 0 && (
              <div className="space-y-2">
                <MyStreamingFilter checked={myStreamingsOnly} onChange={setMyStreamingsOnly} />
                <div className="grid grid-cols-3 gap-2">
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Tipo" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      <SelectItem value="movie">Filmes</SelectItem>
                      <SelectItem value="series">Séries</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={filterProvider} onValueChange={setFilterProvider}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Disponível em" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Disponível em</SelectItem>
                      <SelectItem value="__theaters__">Nos cinemas</SelectItem>
                      <SelectItem value="__coming_soon__">Em breve</SelectItem>
                      {availableProviders.map((p) => (
                        <SelectItem key={p} value={p}>{p}</SelectItem>
                      ))}
                      {hasOtherProviders && (
                        <SelectItem value="__others__">Outros</SelectItem>
                      )}
                    </SelectContent>
                  </Select>

                  <Select value={filterGenre} onValueChange={setFilterGenre}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Gênero" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos gêneros</SelectItem>
                      {availableGenres.map((g) => (
                        <SelectItem key={g} value={g}>{g}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {hasActiveFilters && (
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-muted-foreground">
                      {drawerContent.length} de {rawDrawerContent.length}
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        setFilterType("all");
                        setFilterProvider("all");
                        setFilterGenre("all");
                        setMyStreamingsOnly(false);
                      }}
                    >
                      <X className="h-3 w-3 mr-1" />
                      Limpar
                    </Button>
                  </div>
                )}
              </div>
            )}


            <div className="space-y-3">
              {streamingFilter.isLoading && <p role="status" className="text-sm text-muted-foreground">Conferindo seus streamings…</p>}
              {streamingFilter.error && <p role="alert" className="text-sm text-destructive">Não foi possível conferir a disponibilidade. Tente novamente.</p>}
              {isLoadingDetails && (
                <div className="fixed inset-0 bg-background/50 flex items-center justify-center z-50">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
              )}

              <DndContext
                sensors={dndSensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={drawerContent.map((c) => c.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-3">
                    {drawerContent.map((content) => (
                      <SortableContentCard
                        key={content.id}
                        content={content}
                        disabled={!canReorder}
                        onClick={() => handleCardClick(content)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>

            {drawerContent.length === 0 && !streamingFilter.isLoading && !streamingFilter.error && (
              <div className="text-center py-12">
                <p className="text-muted-foreground">Nenhum conteúdo nesta gavetta</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Adicione conteúdo clicando no botão "Adicionar à Gavetta" nos detalhes do filme/série
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <BottomNav />

      {selectedContent && (
        <ContentDetailDialog
          content={selectedContent}
          open={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          onContentChange={handleContentChange}
        />
      )}

      <CreateDrawerDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onCreateDrawer={handleCreateDrawer}
      />

      {shareDrawerId && (
        <ShareDrawerDialog
          open={!!shareDrawerId}
          onOpenChange={(open) => { if (!open) setShareDrawerId(null); }}
          drawerId={shareDrawerId}
          drawerName={shareDrawerName}
          key={shareDrawerId}
          currentPermission={customDrawers.find(d => d.id === shareDrawerId)?.shared_permission || "open"}
          currentVisibility={customDrawers.find(d => d.id === shareDrawerId)?.visibility ?? "friends"}
          publicSlug={customDrawers.find(d => d.id === shareDrawerId)?.public_slug}
          onChanged={() => { void refreshDrawers(); }}
        />
      )}

      <CuratedDrawersDialog
        open={collectionsOpen}
        onOpenChange={setCollectionsOpen}
        initialCollectionId={openCollectionId}
        onSelectTitle={handleCardClick}
      />

      {manageMembersDrawerId && (
        <ManageMembersDialog
          open={!!manageMembersDrawerId}
          onOpenChange={(open) => { if (!open) setManageMembersDrawerId(null); }}
          drawerId={manageMembersDrawerId}
          drawerName={manageMembersDrawerName}
        />
      )}
    </div>
  );
}
