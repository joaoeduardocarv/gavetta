import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { toDrawersTab } from "./drawersTab";
import Explore from "@/pages/Explore";

function Where() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}

describe("abas da tela Gavettas", () => {
  it("aceita só as abas conhecidas; o resto cai em Minhas", () => {
    expect(toDrawersTab("seguindo")).toBe("seguindo");
    expect(toDrawersTab("explorar")).toBe("explorar");
    expect(toDrawersTab(null)).toBe("minhas");
    expect(toDrawersTab("qualquer")).toBe("minhas");
  });

  it("o endereço /explorar abre a aba Explorar", () => {
    render(
      <MemoryRouter initialEntries={["/explorar"]}>
        <Routes>
          <Route path="/explorar" element={<Explore />} />
          <Route path="/" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("/?aba=explorar")).toBeInTheDocument();
  });
});
