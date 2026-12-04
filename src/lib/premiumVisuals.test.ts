import { describe, it, expect } from "vitest";
import { allowedTheme, THEMES, EXTRA_THEMES, canRenderAd, isFeedAdPosition } from "./premiumVisuals";

describe("Vantagens visuais Gavetta+", () => {
  it("oferece três temas extras além de claro e escuro", () => {
    expect(EXTRA_THEMES).toEqual(["cinema-noir", "technicolor", "cine-marrocos"]);
    expect(THEMES).toHaveLength(5);
  });
  it("mantém os temas extras somente para premium com lançamento habilitado", () => {
    for (const theme of EXTRA_THEMES) {
      expect(allowedTheme(theme, true, true)).toBe(theme);
      expect(allowedTheme(theme, false, true)).toBe("dark");
      expect(allowedTheme(theme, true, false)).toBe("dark");
    }
    expect(allowedTheme("light", false, false)).toBe("light");
    expect(allowedTheme("dark", false, false)).toBe("dark");
  });
  it("nunca autoriza anúncios para premium", () => {
    expect(canRenderAd(true, false, true)).toBe(false);
    expect(canRenderAd(false, false, true)).toBe(true);
  });
  it("não exibe anúncio nem link enquanto não houver anúncio ou acesso ainda estiver carregando", () => {
    expect(canRenderAd(false, false, false)).toBe(false);
    expect(canRenderAd(false, true, true)).toBe(false);
  });
  it("reserva posição no feed a cada oito itens", () => {
    expect(Array.from({ length: 24 }, (_, i) => i).filter(isFeedAdPosition)).toEqual([7, 15, 23]);
  });
});