import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import DrawerPage from "./DrawerPage";

const mockRpc = vi.fn();
let mockUser: { id: string } | null = null;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, loading: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

function renderPage(slug = "abc123def456") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <HelmetProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[`/g/${slug}`]}>
          <Routes><Route path="/g/:slug" element={<DrawerPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

const publicDrawer = {
  id: "d1", slug: "abc123def456", name: "Noite de terror", icon: "Star", visibility: "public",
  owner: { username: "joana", handle: "joana", avatar_url: null },
  is_owner: false, is_member: false, can_edit: false,
  items: [
    { production_id: "movie-694", production_type: "movie", title: "O Iluminado", poster_url: null, release_date: "1980-05-23", type: "movie", genres: ["Terror"] },
    { production_id: "tv-1399", production_type: "tv", title: "Uma Série", poster_url: null, release_date: "2011-04-17", type: "series", genres: [] },
  ],
};

describe("DrawerPage (/g/:slug)", () => {
  beforeEach(() => { vi.clearAllMocks(); mockUser = null; });

  it("mostra a gaveta pública para quem não tem conta, com links para os títulos", async () => {
    mockRpc.mockResolvedValue({ data: publicDrawer, error: null });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Noite de terror" })).toBeInTheDocument();
    expect(mockRpc).toHaveBeenCalledWith("get_drawer_page", { _slug: "abc123def456" });
    expect(screen.getByRole("link", { name: /O Iluminado/ })).toHaveAttribute("href", "/m/694");
    expect(screen.getByRole("link", { name: /Uma Série/ })).toHaveAttribute("href", "/s/1399");
    expect(screen.getByText("Pública")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Criar minha conta" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Abrir nas minhas gavettas" })).not.toBeInTheDocument();
  });

  it("para quem participa, oferece abrir nas próprias gavettas", async () => {
    mockUser = { id: "u2" };
    mockRpc.mockResolvedValue({ data: { ...publicDrawer, visibility: "private", is_member: true }, error: null });
    renderPage();
    expect(await screen.findByRole("link", { name: "Abrir nas minhas gavettas" })).toHaveAttribute("href", "/my-drawers?drawer=d1");
    expect(screen.getByText("Você participa")).toBeInTheDocument();
  });

  it("sem acesso, explica e convida a entrar", async () => {
    mockRpc.mockResolvedValue({ data: null, error: null });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Esta gavetta não está disponível" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Entrar no Gavetta" })).toHaveAttribute("href", "/auth");
  });
});
