import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import DrawerPage from "./DrawerPage";

const mockRpc = vi.fn();
const mockInsert = vi.fn();
const mockDeleteEq = vi.fn();
const mockFrom = vi.fn();
let mockUser: { id: string } | null = null;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (table: string) => {
      mockFrom(table);
      return {
        insert: (row: unknown) => mockInsert(table, row),
        delete: () => ({ eq: (c1: string, v1: string) => ({ eq: (c2: string, v2: string) => mockDeleteEq(table, { [c1]: v1, [c2]: v2 }) }) }),
      };
    },
  },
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
          <Routes>
            <Route path="/g/:slug" element={<DrawerPage />} />
            <Route path="/auth" element={<p>Tela de login</p>} />
          </Routes>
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

  it("quem não é dono curte e segue; os contadores aparecem", async () => {
    mockUser = { id: "u3" };
    mockInsert.mockResolvedValue({ error: null });
    mockRpc.mockResolvedValue({ data: { ...publicDrawer, like_count: 2, follow_count: 1, liked: false, following: false }, error: null });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Curtir" }));
    await waitFor(() => expect(mockInsert).toHaveBeenCalledWith("drawer_likes", { user_id: "u3", drawer_id: "d1" }));
    fireEvent.click(screen.getByRole("button", { name: "Seguir" }));
    await waitFor(() => expect(mockInsert).toHaveBeenCalledWith("drawer_follows", { user_id: "u3", drawer_id: "d1" }));
    expect(screen.getByText("2 curtidas · 1 seguidor")).toBeInTheDocument();
  });

  it("descurtir remove só a curtida do próprio usuário", async () => {
    mockUser = { id: "u3" };
    mockDeleteEq.mockResolvedValue({ error: null });
    mockRpc.mockResolvedValue({ data: { ...publicDrawer, like_count: 1, liked: true }, error: null });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Curtida" }));
    await waitFor(() => expect(mockDeleteEq).toHaveBeenCalledWith("drawer_likes", { drawer_id: "d1", user_id: "u3" }));
  });

  it("sem conta, curtir leva para o login", async () => {
    mockRpc.mockResolvedValue({ data: publicDrawer, error: null });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Curtir" }));
    expect(await screen.findByText("Tela de login")).toBeInTheDocument();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("o dono não vê curtir/seguir; admin vê a moderação do Explorar", async () => {
    mockUser = { id: "owner" };
    mockRpc.mockResolvedValue({ data: { ...publicDrawer, is_owner: true, viewer_is_admin: true, hidden_from_explore: false }, error: null });
    renderPage();
    expect(await screen.findByRole("button", { name: "Ocultar do Explorar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Curtir" })).not.toBeInTheDocument();
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    fireEvent.click(screen.getByRole("button", { name: "Ocultar do Explorar" }));
    await waitFor(() => expect(mockRpc).toHaveBeenCalledWith("admin_set_drawer_hidden", { _drawer_id: "d1", _hidden: true }));
  });

  it("o dono é avisado quando a moderação ocultou a gaveta", async () => {
    mockUser = { id: "owner" };
    mockRpc.mockResolvedValue({ data: { ...publicDrawer, is_owner: true, hidden_from_explore: true }, error: null });
    renderPage();
    expect(await screen.findByText(/não aparece no Explorar por decisão da moderação/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Explorar/ })).not.toBeInTheDocument();
  });
});
