import { useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bell, EyeOff, Eye, Film, Heart, Loader2, Lock, Share2, Tv, User } from "lucide-react";
import { countLabel, useDrawerReaction, useSetDrawerHidden, type DrawerReaction } from "@/hooks/useDrawerSocial";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { getAvatarById } from "@/components/AvatarPickerDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollectionMosaic } from "@/components/CuratedDrawersDialog";
import { drawerRuleMessage, drawerShareUrl, drawerVisibilityOption, titlePagePath, toDrawerVisibility } from "@/lib/drawerVisibility";
import gavetaLogo from "@/assets/gavettalogo.png";

export interface DrawerPageItem {
  production_id: string;
  production_type: string;
  title: string | null;
  poster_url: string | null;
  release_date: string | null;
  type: string | null;
  genres: string[];
}

export interface DrawerPageData {
  id: string;
  slug: string;
  name: string;
  icon: string;
  visibility: string;
  owner: { username: string | null; handle: string | null; avatar_url: string | null } | null;
  is_owner: boolean;
  is_member: boolean;
  can_edit: boolean;
  items: DrawerPageItem[];
  like_count?: number;
  follow_count?: number;
  liked?: boolean;
  following?: boolean;
  viewer_is_admin?: boolean;
  /** Só vem preenchido para o dono e para admins. */
  hidden_from_explore?: boolean | null;
}

function year(date: string | null): string | null {
  if (!date) return null;
  const y = date.slice(0, 4);
  return /^\d{4}$/.test(y) ? y : null;
}

export default function DrawerPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const reaction = useDrawerReaction();
  const setHidden = useSetDrawerHidden();

  const query = useQuery({
    queryKey: ["drawer-page", slug, user?.id ?? "anon"],
    enabled: !authLoading,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_drawer_page", { _slug: slug });
      if (error) throw error;
      return data as unknown as DrawerPageData | null;
    },
  });

  const drawer = query.data;
  const shareUrl = drawerShareUrl(slug);
  const posters = useMemo(
    () => (drawer?.items ?? []).map((i) => i.poster_url).filter((p): p is string => !!p && p.startsWith("http")),
    [drawer],
  );

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: drawer?.name ?? "Gavetta", url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copiado" });
    } catch {
      // O usuário cancelou o compartilhamento do sistema: nada a fazer.
    }
  };

  const react = (kind: DrawerReaction, on: boolean) => {
    if (!drawer) return;
    if (!user) {
      navigate("/auth");
      return;
    }
    reaction.mutate(
      { drawerId: drawer.id, kind, on },
      {
        onSuccess: () => {
          if (kind === "follow" && on) {
            toast({ title: "Você está seguindo esta gavetta", description: "Ela aparece em Minhas gavettas, na seção Seguindo." });
          }
        },
        onError: (error) => toast({ title: "Não foi possível agora", description: drawerRuleMessage(error), variant: "destructive" }),
      },
    );
  };

  const toggleHidden = () => {
    if (!drawer) return;
    const hidden = !drawer.hidden_from_explore;
    setHidden.mutate(
      { drawerId: drawer.id, hidden },
      {
        onSuccess: () => toast({ title: hidden ? "Gavetta oculta do Explorar" : "Gavetta de volta ao Explorar" }),
        onError: (error) => toast({ title: "Não foi possível alterar", description: drawerRuleMessage(error), variant: "destructive" }),
      },
    );
  };

  if (authLoading || query.isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center" role="status">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <span className="sr-only">Carregando gavetta</span>
      </div>
    );
  }

  if (query.isError || !drawer) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4 px-6 text-center">
        <Helmet>
          <title>Gavetta indisponível · Gavetta</title>
          <meta name="robots" content="noindex" />
        </Helmet>
        <Lock className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold">Esta gavetta não está disponível</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          {query.isError
            ? "Não conseguimos carregar agora. Tente de novo em instantes."
            : user
              ? "Ela pode ser privada, só para amigos do dono, ou ter sido apagada."
              : "Ela pode ser privada ou só para amigos. Entre na sua conta para ver se você tem acesso."}
        </p>
        <div className="flex gap-2">
          {query.isError && <Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button>}
          {!user && <Button asChild><Link to="/auth">Entrar no Gavetta</Link></Button>}
          {user && <Button asChild variant="outline"><Link to="/my-drawers">Minhas gavettas</Link></Button>}
        </div>
      </div>
    );
  }

  const visibility = drawerVisibilityOption(toDrawerVisibility(drawer.visibility));
  const VisibilityIcon = visibility.icon;
  const ownerName = drawer.owner?.username ?? "alguém";
  const avatar = getAvatarById(drawer.owner?.avatar_url ?? "");
  const isPublic = drawer.visibility === "public";

  return (
    <div className="min-h-screen bg-background pb-12">
      <Helmet>
        <title>{`${drawer.name} · gavetta de ${ownerName} · Gavetta`}</title>
        <meta name="description" content={`${drawer.items.length} filmes e séries na gavetta "${drawer.name}", de ${ownerName}, no Gavetta.`} />
        <meta property="og:title" content={`${drawer.name} · Gavetta`} />
        <meta property="og:description" content={`${drawer.items.length} títulos escolhidos por ${ownerName}.`} />
        <meta property="og:url" content={shareUrl} />
        {posters[0] && <meta property="og:image" content={posters[0]} />}
        {!isPublic && <meta name="robots" content="noindex" />}
      </Helmet>

      <div className="flex items-center justify-center py-4 border-b border-border/50">
        <Link to={user ? "/my-drawers" : "/welcome"} aria-label="Ir para o Gavetta">
          <img src={gavetaLogo} alt="Gavetta" className="h-7 dark:brightness-0 dark:invert" />
        </Link>
      </div>

      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/20 via-primary/5 to-background" />
        <div className="relative mx-auto flex max-w-lg flex-col items-center px-6 pt-8 pb-6 text-center">
          <CollectionMosaic posters={posters} className="h-36 w-28 rounded-xl shadow-lg" />
          <h1 className="mt-4 break-words font-heading text-2xl font-bold">{drawer.name}</h1>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Avatar className="h-6 w-6">
              {avatar ? <AvatarImage src={avatar.src} alt="" /> : <AvatarFallback><User className="h-3 w-3" /></AvatarFallback>}
            </Avatar>
            {drawer.owner?.username ? (
              <Link to={`/u/${drawer.owner.username}`} className="hover:underline">de {drawer.owner.username}</Link>
            ) : (
              <span>de {ownerName}</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Badge variant="secondary">{drawer.items.length} {drawer.items.length === 1 ? "título" : "títulos"}</Badge>
            <Badge variant="outline" className="gap-1"><VisibilityIcon className="h-3 w-3" aria-hidden="true" />{visibility.label}</Badge>
            {drawer.is_member && <Badge variant="outline">Você participa</Badge>}
          </div>
          <div className="mt-4 flex gap-2">
            {(drawer.is_owner || drawer.is_member) && (
              <Button asChild size="sm"><Link to={`/my-drawers?drawer=${drawer.id}`}>Abrir nas minhas gavettas</Link></Button>
            )}
            <Button variant="outline" size="sm" className="gap-2" onClick={handleShare}>
              <Share2 className="h-4 w-4" />Compartilhar
            </Button>
          </div>
          {!drawer.is_owner && (
            <div className="mt-3 flex gap-2">
              <Button
                variant={drawer.liked ? "secondary" : "outline"}
                size="sm"
                className="gap-2"
                aria-pressed={!!drawer.liked}
                disabled={reaction.isPending}
                onClick={() => react("like", !drawer.liked)}
              >
                <Heart className={`h-4 w-4 ${drawer.liked ? "fill-destructive text-destructive" : ""}`} />
                {drawer.liked ? "Curtida" : "Curtir"}
              </Button>
              <Button
                variant={drawer.following ? "secondary" : "outline"}
                size="sm"
                className="gap-2"
                aria-pressed={!!drawer.following}
                disabled={reaction.isPending}
                onClick={() => react("follow", !drawer.following)}
              >
                <Bell className={`h-4 w-4 ${drawer.following ? "fill-current" : ""}`} />
                {drawer.following ? "Seguindo" : "Seguir"}
              </Button>
            </div>
          )}
          {(drawer.like_count ?? 0) + (drawer.follow_count ?? 0) > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              {countLabel(drawer.like_count ?? 0, "curtida", "curtidas")} · {countLabel(drawer.follow_count ?? 0, "seguidor", "seguidores")}
            </p>
          )}
          {drawer.is_owner && isPublic && drawer.hidden_from_explore && (
            <p className="mt-2 max-w-xs text-xs text-muted-foreground">
              Esta gavetta não aparece no Explorar por decisão da moderação. O link continua funcionando.
            </p>
          )}
          {drawer.viewer_is_admin && isPublic && (
            <Button variant="ghost" size="sm" className="mt-2 gap-2 text-xs" disabled={setHidden.isPending} onClick={toggleHidden}>
              {drawer.hidden_from_explore ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {drawer.hidden_from_explore ? "Mostrar no Explorar" : "Ocultar do Explorar"}
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-lg space-y-3 px-4">
        {drawer.items.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">Esta gavetta ainda está vazia.</p>
        )}
        <ol className="space-y-2">
          {drawer.items.map((item) => {
            const path = titlePagePath(item.production_id);
            const isSeries = item.production_type === "tv" || item.type === "series" || item.type === "tv";
            const TypeIcon = isSeries ? Tv : Film;
            const body = (
              <>
                {item.poster_url?.startsWith("http") ? (
                  <img src={item.poster_url} alt="" loading="lazy" className="h-20 w-14 shrink-0 rounded-md object-cover" />
                ) : (
                  <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-md bg-muted" aria-hidden="true">
                    <TypeIcon className="h-5 w-5 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.title ?? "Título"}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <TypeIcon className="h-3 w-3" aria-hidden="true" />
                    {isSeries ? "Série" : "Filme"}
                    {year(item.release_date) && ` · ${year(item.release_date)}`}
                  </p>
                  {item.genres.length > 0 && (
                    <p className="truncate text-xs text-muted-foreground">{item.genres.slice(0, 3).join(", ")}</p>
                  )}
                </div>
              </>
            );
            return (
              <li key={item.production_id}>
                {path ? (
                  <Link to={path} className="flex items-center gap-3 rounded-lg border bg-card p-2 transition-colors hover:border-accent/50">
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border bg-card p-2">{body}</div>
                )}
              </li>
            );
          })}
        </ol>

        {!user && (
          <section className="mt-8 rounded-xl border border-accent/30 bg-accent/5 p-5 text-center">
            <h2 className="font-heading text-lg font-semibold">Monte as suas gavettas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Organize o que você quer ver, o que está vendo e o que já viu. É grátis.
            </p>
            <Button asChild className="mt-4"><Link to="/auth">Criar minha conta</Link></Button>
          </section>
        )}
      </main>
    </div>
  );
}
