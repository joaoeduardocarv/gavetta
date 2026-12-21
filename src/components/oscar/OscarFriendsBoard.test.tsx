import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OscarFriendsBoard } from "./OscarFriendsBoard";

const mockRpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

function renderBoard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><OscarFriendsBoard editionId="e1" year={2027} /></MemoryRouter>
    </QueryClientProvider>,
  );
}

const me = { username: "ana", avatar_url: null, is_me: true, picks_count: 20, completed: true };
const bia = { username: "bia", avatar_url: null, is_me: false, picks_count: 7, completed: false };

describe("Bolão dos amigos", () => {
  beforeEach(() => vi.clearAllMocks());

  it("antes da trava mostra só quem joga e quanto já escolheu", async () => {
    mockRpc.mockResolvedValue({ data: { revealed: false, winners_marked: 0, participants: [
      { ...me, points: null, major_points: null, picks: null },
      { ...bia, points: null, major_points: null, picks: null },
    ] }, error: null });
    renderBoard();
    expect(await screen.findByText("Você")).toBeInTheDocument();
    expect(mockRpc).toHaveBeenCalledWith("oscar_friends_board", { _edition_id: "e1" });
    expect(screen.getByText("Cédula completa")).toBeInTheDocument();
    expect(screen.getByText("7 categorias escolhidas")).toBeInTheDocument();
    expect(screen.queryByText(/pontos?$/)).not.toBeInTheDocument();
    expect(screen.queryByText("Ver palpites")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chamar amigos" })).toBeInTheDocument();
  });

  it("depois da trava mostra ranking, pontos e palpites com acertos", async () => {
    mockRpc.mockResolvedValue({ data: { revealed: true, winners_marked: 3, participants: [
      { ...bia, points: 2, major_points: 1, picks: [{ category_id: "c1", category: "Melhor Filme", is_major: true, title: "A Odisseia", sub: null, image: null, kind: "film", hit: true }] },
      { ...me, points: 1, major_points: 1, picks: [] },
    ] }, error: null });
    renderBoard();
    expect(await screen.findByText("2 pontos")).toBeInTheDocument();
    expect(screen.getByText("1 ponto")).toBeInTheDocument();
    expect(screen.getByText("A Odisseia")).toBeInTheDocument();
    expect(screen.getByLabelText("Acertou")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chamar amigos" })).not.toBeInTheDocument();
  });

  it("sem amigos jogando, explica como o bolão se forma", async () => {
    mockRpc.mockResolvedValue({ data: { revealed: false, winners_marked: 0, participants: [{ ...me, points: null, major_points: null, picks: null }] }, error: null });
    renderBoard();
    expect(await screen.findByText("Nenhum amigo seu entrou no bolão ainda.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Adicionar amigos" })).toHaveAttribute("href", "/friends");
  });
});
