import { describe, expect, it, vi } from "vitest";
import type { ContentDrawerAssignment } from "@/contexts/DrawerContext";

const movies = [
  // Nota 10 com 3 votos: antes ganhava "joia escondida"; agora fica de fora.
  { id: 1, title: "Obscuro", original_title: "Obscuro", poster_path: "/a.jpg", backdrop_path: null, release_date: "2020-01-01", overview: "", vote_average: 10, vote_count: 3, popularity: 1, genre_ids: [27] },
  { id: 2, title: "Terror Bom", original_title: "Terror Bom", poster_path: "/b.jpg", backdrop_path: null, release_date: "2020-01-01", overview: "", vote_average: 7.8, vote_count: 900, popularity: 50, genre_ids: [27] },
];

vi.mock("@/lib/tmdb", async (orig) => {
  const real = await orig<typeof import("@/lib/tmdb")>();
  return {
    ...real,
    discoverMovies: vi.fn(async () => { return movies; }),
    discoverTVShows: vi.fn(async () => []),
    getMovieWatchProviders: vi.fn(async () => null),
    getTVWatchProviders: vi.fn(async () => null),
  };
});

import { destinyReason, explainGenres, pickDestinyContent } from "./destinyDrawer";

function rated(id: number, genres: string[], rating: number): ContentDrawerAssignment {
  return {
    contentId: `movie-${id}`, productionId: `movie-${id}`, productionType: "movie",
    content: { id: `movie-${id}`, title: `F${id}`, type: "movie", genres } as never,
    defaultDrawer: "watched", customDrawers: [], rating, comment: null, rewatchCount: 0,
  };
}

describe("Gavetta Mágica", () => {
  it("explica com os gêneros do título escolhido", () => {
    expect(explainGenres(["Terror", "Suspense"], ["Drama", "Terror"])).toEqual(["Terror"]);
    expect(destinyReason({ content: {} as never, topGenres: ["Drama", "Comédia"], reasonGenres: ["Terror"] }))
      .toBe("Você curte muito Terror — esse foi escolhido pra você.");
    expect(destinyReason({ content: {} as never, topGenres: ["Drama"], reasonGenres: [] }))
      .toBe("Você curte muito Drama — esse foi escolhido pra você.");
  });

  it("ignora títulos com poucos votos e não repete o que já está nas gavetas", async () => {
    const assignments = [rated(10, ["Terror"], 9), rated(11, ["Terror"], 8)];
    for (let i = 0; i < 20; i++) {
      const pick = await pickDestinyContent(assignments, new Set(), { type: "movie" });
      expect(pick?.content.id).toBe("movie-2");
      expect(pick?.reasonGenres).toEqual(["Terror"]);
    }
  });

  it("não sugere título que a pessoa já tem", async () => {
    const assignments = [rated(2, ["Terror"], 9)];
    expect(await pickDestinyContent(assignments, new Set(), { type: "movie" })).toBeNull();
  });

});
