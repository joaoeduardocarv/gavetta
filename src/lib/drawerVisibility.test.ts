import { describe, expect, it } from "vitest";
import { drawerRuleMessage, drawerShareUrl, titlePagePath, toDrawerVisibility } from "./drawerVisibility";
import { collectionProgress, titleKey, type CollectionItem } from "@/hooks/useCuratedCollections";

describe("regras de gavetas no cliente", () => {
  it("normaliza a visibilidade, com 'Amigos' como padrão (comportamento anterior)", () => {
    expect(toDrawerVisibility("public")).toBe("public");
    expect(toDrawerVisibility("private")).toBe("private");
    expect(toDrawerVisibility(undefined)).toBe("friends");
    expect(toDrawerVisibility("qualquer")).toBe("friends");
  });

  it("mostra só o texto em português das recusas do servidor", () => {
    expect(drawerRuleMessage({ message: "PREMIUM_REQUIRED: Gavettas públicas são exclusivas do Gavetta+" })).toBe(
      "Gavettas públicas são exclusivas do Gavetta+",
    );
    expect(drawerRuleMessage({ message: "DRAWER_MEMBER_LIMIT: Esta gavetta já tem 10 convidados" })).toBe(
      "Esta gavetta já tem 10 convidados",
    );
    expect(drawerRuleMessage(null, "Falhou")).toBe("Falhou");
  });

  it("monta o link da gaveta e das páginas de título", () => {
    expect(drawerShareUrl("abc123def456", "https://gavetta.com.br")).toBe("https://gavetta.com.br/g/abc123def456");
    expect(titlePagePath("movie-1726")).toBe("/m/1726");
    expect(titlePagePath("tmdb-tv-1399")).toBe("/s/1399");
    expect(titlePagePath("manual-1")).toBeNull();
  });

  it("conta o progresso de uma coleção pelos títulos assistidos, em qualquer formato de id", () => {
    const items = [1726, 1724, 10138].map<CollectionItem>((id, i) => ({
      key: `movie-${id}`, mediaType: "movie", tmdbId: id, title: `F${i}`, posterUrl: null, position: i,
    }));
    const watched = new Set(["tmdb-movie-1726", "movie-10138", "tv-1726"].map((id) => titleKey(id)!));
    expect(collectionProgress(items, watched)).toBe(2);
  });
});
