import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ExploreContent } from "./ExploreContent";

const mockRpc = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, loading: false }) }));
vi.mock("@/components/oscar/OscarEntryButton", () => ({ OscarEntryButton: () => null }));
vi.mock("@/components/CuratedDrawersDialog", () => ({
  CollectionMosaic: () => <div />,
  CollectionProgress: ({ watched, total }: { watched: number; total: number }) => <span>{watched} de {total}</span>,
}));
vi.mock("@/hooks/useCuratedCollections", () => ({
  useCuratedCollections: () => ({
    isLoading: false,
    collections: [{ id: "c1", slug: "mcu", name: "Universo Marvel", description: null, items: [], isFollowing: true, watchedCount: 0 }],
  }),
}));

const drawer = {
  id: "d1", slug: "abc123def456", name: "Noite de terror",
  owner: { username: "joana", avatar_url: null },
  item_count: 12, like_count: 3, follow_count: 1, is_owner: false, liked: true, following: false, posters: [],
};

const onOpenCollection = vi.fn();

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><ExploreContent onOpenCollection={onOpenCollection} /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Aba Explorar", () => {
  beforeEach(() => vi.clearAllMocks());

  it("mostra Coleções Gavetta e gavettas populares com link público", async () => {
    mockRpc.mockResolvedValue({ data: [drawer], error: null });
    renderPage();
    expect(screen.getByText("Universo Marvel")).toBeInTheDocument();
    const card = await screen.findByRole("link", { name: /Noite de terror/ });
    expect(card).toHaveAttribute("href", "/g/abc123def456");
    expect(card).toHaveTextContent("de joana");
    expect(card).toHaveTextContent("12 títulos");
    expect(mockRpc).toHaveBeenCalledWith("explore_public_drawers", { _sort: "popular", _limit: 24 });
  });

  it("abre a coleção escolhida", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Universo Marvel/ }));
    expect(onOpenCollection).toHaveBeenCalledWith("c1");
  });

  it("sem gavettas públicas, explica como aparecer", async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    renderPage();
    expect(await screen.findByText("Ainda não há gavettas públicas por aqui.")).toBeInTheDocument();
  });

  it("erro ao carregar oferece tentar de novo", async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: "falhou" } });
    renderPage();
    const retry = await screen.findByRole("button", { name: "Tentar novamente" });
    mockRpc.mockResolvedValue({ data: [drawer], error: null });
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByRole("link", { name: /Noite de terror/ })).toBeInTheDocument());
  });
});
