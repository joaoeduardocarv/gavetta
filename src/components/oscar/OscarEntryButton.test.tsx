import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { OscarEntryButton } from "./OscarEntryButton";

let edition: Record<string, unknown> | null = null;
const maybeSingle = vi.fn(async () => ({ data: edition, error: null }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }) },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, loading: false }) }));

function renderButton() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter><OscarEntryButton /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Atalho do Meu Oscar", () => {
  beforeEach(() => vi.clearAllMocks());

  it("não aparece enquanto o evento não está visível (rascunho para quem não é admin)", async () => {
    edition = null;
    renderButton();
    await waitFor(() => expect(maybeSingle).toHaveBeenCalled());
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("aberto, leva para a cédula e diz a fase", async () => {
    edition = { id: "e1", year: 2027, ceremony_date: "2027-03-14", mode: "predictions", status: "open", locks_at: "2999-01-01T00:00:00Z" };
    renderButton();
    const link = await screen.findByRole("link", { name: "Abrir Meu Oscar 2027" });
    expect(link).toHaveAttribute("href", "/meu-oscar-2027");
    expect(link).toHaveTextContent("Esquenta: faça seus palpites");
  });
});
