import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Flame, Flag, Star, Tv, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getTMDBImageUrl } from "@/lib/tmdb";
import {
  formatMonthLabel,
  MONTH_SHORT_PT,
  type UserStatsResponse,
} from "@/lib/statsCalculations";

interface StatsChartsProps {
  stats: UserStatsResponse;
}

function resolvePoster(url: string | null | undefined): string {
  if (!url) return "/placeholder.svg";
  if (url.startsWith("http") || url.startsWith("/placeholder") || url.startsWith("/assets/")) {
    return url;
  }
  if (url.startsWith("/")) return getTMDBImageUrl(url, "w185");
  return url;
}

export function StatsCharts({ stats }: StatsChartsProps) {
  const ratingData = (stats.rating_distribution ?? []).map((item) => ({
    label: String(item.rating),
    count: item.count,
  }));

  const genreData = (stats.top_genres ?? []).map((item) => ({
    genre: item.genre,
    count: item.count,
  }));

  const monthlyData = (stats.monthly_activity ?? []).map((item) => ({
    label: MONTH_SHORT_PT[item.month - 1] ?? String(item.month),
    count: item.count,
    titles: item.titles,
    episodes: item.episodes,
  }));

  const mostActive = stats.most_active_month;
  const brazilian = stats.brazilian_pct;
  const binged = stats.most_binged_series;
  const topTitles = stats.top_titles ?? [];
  const hasRatings = ratingData.some((r) => r.count > 0);
  const hasMonthly = monthlyData.some((m) => m.count > 0);

  return (
    <div className="space-y-4">
      {/* Destaques rápidos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Calendar className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Mês mais ativo</p>
              <p className="text-base font-bold text-foreground truncate">
                {mostActive ? formatMonthLabel(mostActive.month, mostActive.year) : "Sem atividade"}
              </p>
              {mostActive && (
                <p className="text-xs text-muted-foreground">
                  {mostActive.titles} título{mostActive.titles === 1 ? "" : "s"} · {mostActive.episodes} ep.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <Flag className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Produções brasileiras</p>
              <p className="text-base font-bold text-foreground">
                {brazilian ? `${brazilian.percentage.toLocaleString("pt-BR")}%` : "0%"}
              </p>
              <p className="text-xs text-muted-foreground">
                {brazilian ? `${brazilian.count} de ${brazilian.total} títulos` : "0 títulos"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Série mais maratonada */}
      {binged && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Flame className="h-4 w-4 text-accent" aria-hidden="true" />
              Série mais maratonada
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-4">
            <img
              src={resolvePoster(binged.poster_url)}
              alt={binged.title}
              className="h-20 w-14 rounded-md object-cover bg-muted shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-foreground truncate">{binged.title}</p>
              <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
                <Tv className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {binged.episodes_watched} episódio{binged.episodes_watched === 1 ? "" : "s"} ·{" "}
                {binged.estimated_hours.toLocaleString("pt-BR")}h
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Distribuição de notas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Distribuição de notas</CardTitle>
        </CardHeader>
        <CardContent>
          {hasRatings ? (
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ratingData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(value: number) => [`${value} título(s)`, "Quantidade"]}
                    labelFormatter={(label) => `Nota ${label}`}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="hsl(var(--primary))" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Avalie títulos ou episódios para ver sua distribuição de notas.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Top gêneros */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Top gêneros</CardTitle>
        </CardHeader>
        <CardContent>
          {genreData.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={genreData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                >
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis
                    type="category"
                    dataKey="genre"
                    width={108}
                    tick={{ fontSize: 12 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(value: number) => [`${value} título(s)`, "Assistidos"]}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {genreData.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={idx === 0 ? "hsl(var(--accent))" : "hsl(var(--primary))"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum gênero registrado neste período.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Atividade por mês */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Atividade por mês</CardTitle>
        </CardHeader>
        <CardContent>
          {hasMonthly ? (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted) / 0.4)" }}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(value: number) => [`${value} ações`, "Títulos + episódios"]}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} fill="hsl(var(--accent))" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Sem atividade registrada neste período.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Top 5 títulos por nota */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Top 5 títulos por nota</CardTitle>
        </CardHeader>
        <CardContent>
          {topTitles.length > 0 ? (
            <ol className="space-y-3">
              {topTitles.map((item, idx) => (
                <li key={item.production_id} className="flex items-center gap-3">
                  <span className="w-5 text-sm font-bold text-muted-foreground tabular-nums">
                    {idx + 1}.
                  </span>
                  <img
                    src={resolvePoster(item.poster_url)}
                    alt={item.title}
                    className="h-14 w-10 rounded object-cover bg-muted shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.production_type === "movie" ? "Filme" : "Série"}
                      {item.is_inherited ? " · nota dos episódios" : ""}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-sm font-bold text-foreground tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                    {item.rating}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum título avaliado neste período.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}