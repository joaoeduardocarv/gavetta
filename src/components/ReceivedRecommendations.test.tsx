import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReceivedRecommendations } from "./ReceivedRecommendations";

const recs = [
  { id: "r1", sender_id: "u-bia", production_id: "movie-27205", production_type: "movie", production_data: { id: 27205, title: "A Origem", poster_path: "/x.jpg" }, comment: "Você vai amar", is_read: false, created_at: new Date().toISOString() },
];
const updates: unknown[] = [];

function table(name: string) {
  const chain = {
    select: () => chain, eq: () => chain, order: () => chain, in: () => Promise.resolve({ data: [{ id: "u-bia", username: "Bia", avatar_url: null }], error: null }),
    limit: () => Promise.resolve({ data: name === "recommendations" ? recs : [], error: null }),
    update: (v: unknown) => { updates.push(v); return { eq: () => Promise.resolve({ error: null }) }; },
    delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
  };
  return chain;
}

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (name: string) => table(name) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u-ana" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe("aba Indicações", () => {
  beforeEach(() => { updates.length = 0; });

  it("lista o que os amigos indicaram e abre o título ao tocar", async () => {
    const onOpen = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ReceivedRecommendations onOpen={onOpen} /></QueryClientProvider>);
    expect(await screen.findByText("A Origem")).toBeInTheDocument();
    expect(screen.getByText("Bia")).toBeInTheDocument();
    expect(screen.getByText(/Você vai amar/)).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma indicação ainda")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("A Origem"));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ title: "A Origem" }));
    await waitFor(() => expect(updates).toContainEqual({ is_read: true }));
  });
});
