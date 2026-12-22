import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverMovies, discoverTVShows } from "./tmdb";

describe("busca da Gavetta Mágica no TMDB", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("pede qualquer um dos gêneros (|), não todos ao mesmo tempo (,)", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await discoverMovies({ magic: true, genreIds: [18, 35, 27] });
    await discoverTVShows({ magic: true, genreIds: [18, 10765] });
    const urls = fetchMock.mock.calls.map((c) => decodeURIComponent(String((c as unknown[])[0])));
    expect(urls[0]).toContain("genreIds=18|35|27");
    expect(urls[1]).toContain("genreIds=18|10765");
  });
});
