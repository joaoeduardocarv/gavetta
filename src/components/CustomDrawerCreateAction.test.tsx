import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { CustomDrawerCreateAction } from "./CustomDrawerCreateAction";

function renderAction(props: Partial<React.ComponentProps<typeof CustomDrawerCreateAction>> = {}) {
  const onCreate = vi.fn();
  render(
    <MemoryRouter>
      <CustomDrawerCreateAction
        enabled
        isPremium={false}
        isLoading={false}
        onCreate={onCreate}
        {...props}
      />
    </MemoryRouter>,
  );
  return onCreate;
}

describe("CustomDrawerCreateAction", () => {
  it("permite que assinantes abram a criação", () => {
    const onCreate = renderAction({ isPremium: true });
    fireEvent.click(screen.getByRole("button", { name: "Nova" }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("leva usuários grátis ao Gavetta+ sem abrir a criação", () => {
    const onCreate = renderAction();
    const link = screen.getByRole("link", { name: "Criar gavettas personalizadas com o Gavetta+" });
    expect(link).toHaveAttribute("href", "/gavetta-plus");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("preserva a criação quando o lançamento está desligado", () => {
    const onCreate = renderAction({ enabled: false });
    fireEvent.click(screen.getByRole("button", { name: "Nova" }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("não oferece uma ação enquanto confere o acesso", () => {
    renderAction({ isLoading: true });
    expect(screen.getByRole("button", { name: "Verificando acesso ao Gavetta+" })).toBeDisabled();
  });
});
