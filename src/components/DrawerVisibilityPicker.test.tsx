import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DrawerVisibilityPicker } from "./DrawerVisibilityPicker";

function renderPicker(canPublish: boolean, onChange = vi.fn()) {
  render(
    <MemoryRouter>
      <DrawerVisibilityPicker value="friends" onChange={onChange} canPublish={canPublish} />
    </MemoryRouter>,
  );
  return onChange;
}

describe("DrawerVisibilityPicker", () => {
  it("Gavetta+ escolhe qualquer opção, inclusive Pública", () => {
    const onChange = renderPicker(true);
    fireEvent.click(screen.getByRole("radio", { name: /Pública/ }));
    expect(onChange).toHaveBeenCalledWith("public");
    expect(screen.queryByText(/fazem parte do/)).not.toBeInTheDocument();
  });

  it("sem Gavetta+, 'Pública' fica bloqueada com convite, e 'Só eu' continua livre", () => {
    const onChange = renderPicker(false);
    expect(screen.getByRole("radio", { name: /Pública/ })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Gavetta+" })).toHaveAttribute("href", "/gavetta-plus");
    fireEvent.click(screen.getByRole("radio", { name: /Só eu/ }));
    expect(onChange).toHaveBeenCalledWith("private");
  });
});
