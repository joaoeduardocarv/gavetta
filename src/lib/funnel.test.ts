import { describe, expect, it } from "vitest";
import { funnelEvents, withUtm } from "./funnel";

describe("funil de crescimento", () => {
  it("primeira carga não conta como adição", () => {
    expect(funnelEvents(null, 12, false)).toEqual([]);
  });

  it("adição comum gera add_title", () => {
    expect(funnelEvents(2, 3, false)).toEqual([{ name: "add_title", params: { total: 3 } }]);
  });

  it("chegar a 5 títulos ativa uma vez só", () => {
    expect(funnelEvents(4, 5, false).map((e) => e.name)).toEqual(["add_title", "activation_5_titles"]);
    expect(funnelEvents(4, 5, true).map((e) => e.name)).toEqual(["add_title"]);
    expect(funnelEvents(5, 6, false).map((e) => e.name)).toEqual(["add_title"]);
  });

  it("remover título não gera evento", () => {
    expect(funnelEvents(6, 5, false)).toEqual([]);
  });

  it("marca a origem do link do story", () => {
    expect(withUtm("https://gavetta.com.br/m/27205", "story_titulo"))
      .toBe("https://gavetta.com.br/m/27205?utm_source=instagram&utm_medium=story&utm_campaign=story_titulo");
  });
});
