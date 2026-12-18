import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DeleteAccountDialog } from "./DeleteAccountDialog";

const mockInvoke = vi.fn();
const mockToast = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

function renderDialog(onDeleted = vi.fn()) {
  const onOpenChange = vi.fn();
  render(<DeleteAccountDialog open onOpenChange={onOpenChange} onDeleted={onDeleted} />);
  return { onDeleted, onOpenChange };
}

describe("DeleteAccountDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("só habilita a exclusão depois de digitar EXCLUIR", () => {
    renderDialog();
    const button = screen.getByRole("button", { name: "Excluir conta" });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/para confirmar/), { target: { value: "excluir" } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/para confirmar/), { target: { value: "EXCLUIR" } });
    expect(button).toBeEnabled();
  });

  it("chama a função do servidor com a confirmação e encerra a sessão", async () => {
    mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
    const { onDeleted } = renderDialog();
    fireEvent.change(screen.getByLabelText(/para confirmar/), { target: { value: "EXCLUIR" } });
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(mockInvoke).toHaveBeenCalledWith("delete-account", { body: { confirm: "EXCLUIR" } });
  });

  it("mostra a mensagem do servidor e não encerra a sessão quando falha", async () => {
    mockInvoke.mockResolvedValue({
      data: null,
      error: { context: { json: async () => ({ message: "Contas de administrador não podem ser excluídas pelo app." }) } },
    });
    const { onDeleted } = renderDialog();
    fireEvent.change(screen.getByLabelText(/para confirmar/), { target: { value: "EXCLUIR" } });
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ description: "Contas de administrador não podem ser excluídas pelo app." }),
      ),
    );
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
