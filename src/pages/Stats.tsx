import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Clock, Film, Loader2, Share2, Tv } from "lucide-react";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PremiumGate } from "@/components/premium/PremiumGate";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { StatsCharts } from "@/components/stats/StatsCharts";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useUserStats, getCurrentBrazilYear } from "@/hooks/useUserStats";
import { useStoryShare } from "@/hooks/useStoryShare";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { formatMonthLabel } from "@/lib/statsCalculations";

function BlurredStatsPreview() {
  const bars = [22, 35, 18, 42, 65, 50, 82, 95, 74, 48];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none space-y-4 blur-sm opacity-60"
    >
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="h-3 w-24 rounded bg-muted" />
            <div className="h-5 w-32 rounded bg-muted" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 space-y-2">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-5 w-16 rounded bg-muted" />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardContent className="p-4">
          <div className="h-4 w-40 rounded bg-muted mb-4" />
          <div className="flex items-end gap-2 h-32">
            {bars.map((height, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-t bg-primary/40"
                style={{ height: `${height}%` }}
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Stats() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isPremium, isLoading: premiumLoading } = useIsPremium();
  const { shareRetrospectiveToStory, isGenerating } = useStoryShare();
  const currentYear = getCurrentBrazilYear();
  const [selectedPeriod, setSelectedPeriod] = useState<string>(String(currentYear));
  const [userHandle, setUserHandle] = useState<string | null>(null);

  useEffect(() => {
    if (!isPremium && selectedPeriod !== String(currentYear)) {
      setSelectedPeriod(String(currentYear));
    }
  }, [isPremium, selectedPeriod, currentYear]);

  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("profiles")
      .select("handle")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.handle) setUserHandle(data.handle);
      });
  }, [user?.id]);

  const queryYear: number | null =
    !isPremium
      ? currentYear
      : selectedPeriod === "all"
        ? null
        : Number(selectedPeriod) || currentYear;

  const { data: stats, isLoading, isError, refetch } = useUserStats(
    queryYear,
    !premiumLoading,
  );

  const availableYears = stats?.available_years?.length
    ? stats.available_years
    : [currentYear];

  const periodLabel =
    queryYear === null ? "Todos os tempos" : String(queryYear);

  const handleShareRetrospective = () => {
    if (!stats || !stats.is_premium) return;
    const top = stats.top_titles?.[0] ?? null;
    shareRetrospectiveToStory({
      periodLabel,
      titlesWatched: stats.summary.titles_watched,
      moviesWatched: stats.summary.movies_watched,
      seriesWatched: stats.summary.series_watched,
      episodesWatched: stats.summary.episodes_watched,
      totalHours: stats.summary.total_hours,
      topGenres: (stats.top_genres ?? []).slice(0, 3).map((g) => g.genre),
      topTitle: top
        ? { title: top.title, rating: top.rating, posterUrl: top.poster_url }
        : null,
      mostActiveMonthLabel: stats.most_active_month
        ? formatMonthLabel(stats.most_active_month.month, stats.most_active_month.year)
        : null,
      brazilianPct: stats.brazilian_pct?.percentage ?? null,
      userHandle,
    });
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <Helmet>
        <title>Minhas estatísticas · Gavetta</title>
        <meta name="description" content="Veja seus números, notas, gêneros e retrospectiva no Gavetta." />
        <meta name="robots" content="noindex" />
      </Helmet>
      <Header />

      <main className="container mx-auto px-4 py-6 max-w-lg space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/profile")}
              aria-label="Voltar ao perfil"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-heading text-2xl font-bold text-foreground truncate">
                  Minhas estatísticas
                </h1>
                {isPremium && <PremiumBadge showIcon={false} />}
              </div>
              <p className="text-xs text-muted-foreground">
                {isPremium ? periodLabel : `Resumo de ${currentYear}`}
              </p>
            </div>
          </div>

          {isPremium && (
            <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
              <SelectTrigger className="w-[152px] shrink-0" aria-label="Selecionar período">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
                <SelectItem value="all">Todos os tempos</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        {isLoading || premiumLoading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
            <Skeleton className="h-52 rounded-lg" />
          </div>
        ) : isError || !stats ? (
          <Card>
            <CardContent className="p-6 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                Não foi possível carregar suas estatísticas agora.
              </p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* 3 números do resumo (visíveis para grátis e Gavetta+) */}
            <section aria-label="Resumo do período" className="grid grid-cols-3 gap-3">
              <Card>
                <CardContent className="p-3 sm:p-4 text-center space-y-1">
                  <Film className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums">
                    {stats.summary.titles_watched}
                  </p>
                  <p className="text-xs text-muted-foreground">Títulos</p>
                  <p className="text-[11px] text-muted-foreground">
                    {stats.summary.movies_watched}F · {stats.summary.series_watched}S
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 sm:p-4 text-center space-y-1">
                  <Tv className="h-4 w-4 mx-auto text-primary" aria-hidden="true" />
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums">
                    {stats.summary.episodes_watched}
                  </p>
                  <p className="text-xs text-muted-foreground">Episódios</p>
                  <p className="text-[11px] text-muted-foreground">assistidos</p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-3 sm:p-4 text-center space-y-1">
                  <Clock className="h-4 w-4 mx-auto text-accent" aria-hidden="true" />
                  <p className="text-xl sm:text-2xl font-bold text-foreground tabular-nums">
                    {stats.summary.total_hours.toLocaleString("pt-BR")}h
                  </p>
                  <p className="text-xs text-muted-foreground">Horas</p>
                  <p className="text-[11px] text-muted-foreground">em tela</p>
                </CardContent>
              </Card>
            </section>

            {/* Botão de retrospectiva (só Gavetta+) */}
            {isPremium && stats.is_premium && (
              <Button
                className="w-full"
                onClick={handleShareRetrospective}
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Share2 className="h-4 w-4 mr-2" />
                )}
                Compartilhar minha retrospectiva
              </Button>
            )}

            {/* Gráficos e detalhes completos (Gavetta+) ou prévia borrada + PremiumGate (Grátis) */}
            {isPremium && stats.is_premium ? (
              <StatsCharts stats={stats} />
            ) : (
              <div className="relative">
                <BlurredStatsPreview />
                <div className="absolute inset-0 flex items-center justify-center p-4">
                  <div className="w-full max-w-sm">
                    <PremiumGate feature="stats">
                      <Card className="border-accent/30 bg-card">
                        <CardContent className="p-6 text-center space-y-2">
                          <h3 className="text-base font-semibold text-foreground">
                            Estatísticas completas em breve no Gavetta+
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            Distribuição de notas, top gêneros, histórico por ano e retrospectiva para Stories.
                          </p>
                        </CardContent>
                      </Card>
                    </PremiumGate>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}