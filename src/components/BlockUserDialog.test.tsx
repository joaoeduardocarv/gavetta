import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BlockUserDialog } from "./BlockUserDialog";
import { BlockedUsersDialog } from "./BlockedUsersDialog";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u-ana" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe("bloqueio", () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockImplementation((name: string) => Promise.resolve({
      data: name === "my_blocked_users" ? [{ id: "u-beto", username: "Beto", handle: "beto", avatar_url: null, blocked_at: "2026-12-22T10:00:00Z" }] : null,
      error: null,
    }));
  });

  it("explica o que acontece e só bloqueia ao confirmar", async () => {
    const onOpenChange = vi.fn();
    wrap(<BlockUserDialog target={{ id: "u-beto", username: "Beto" }} onOpenChange={onOpenChange} />);
    expect(screen.getByText("Bloquear Beto?")).toBeInTheDocument();
    expect(screen.getByText(/Ninguém recebe aviso do bloqueio/)).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalledWith("block_user", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("block_user", { _user: "u-beto" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("lista quem eu bloqueei e permite desbloquear", async () => {
    wrap(<BlockedUsersDialog open onOpenChange={vi.fn()} />);
    expect(await screen.findByText("Beto")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Desbloquear" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("unblock_user", { _user: "u-beto" }));
  });
});
