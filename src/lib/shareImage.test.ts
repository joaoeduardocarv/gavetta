import { afterEach, describe, expect, it, vi } from "vitest";
import { fileSafeName, shareImageFile } from "./shareImage";

const file = () => new File([new Uint8Array([1])], "gavetta-x.png", { type: "image/png" });
function err(name: string) { const e = new Error(name); e.name = name; return e; }

describe("compartilhar story", () => {
  afterEach(() => vi.restoreAllMocks());

  it("abre a folha do sistema só com o arquivo e o título", async () => {
    const share = vi.fn(async () => {});
    const out = await shareImageFile(file(), "Duna - Gavetta", { share, canShare: () => true });
    expect(out).toBe("shared");
    expect(share).toHaveBeenCalledWith({ files: [expect.any(File)], title: "Duna - Gavetta" });
  });

  it("cancelar não é erro", async () => {
    const out = await shareImageFile(file(), "t", { share: vi.fn(async () => { throw err("AbortError"); }), canShare: () => true });
    expect(out).toBe("cancelled");
  });

  it("toque vencido no Safari pede um novo toque", async () => {
    const out = await shareImageFile(file(), "t", { share: vi.fn(async () => { throw err("NotAllowedError"); }), canShare: () => true });
    expect(out).toBe("needs_tap");
  });

  it("sem suporte a arquivos, baixa a imagem (não compartilha só o link)", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const share = vi.fn(async () => {});
    const out = await shareImageFile(file(), "t", { share, canShare: () => false });
    expect(out).toBe("downloaded");
    expect(share).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it("nome de arquivo sem acentos nem barras", () => {
    expect(fileSafeName("Ainda Estou Aqui: Parte 1/2")).toBe("ainda-estou-aqui-parte-1-2");
    expect(fileSafeName("!!!")).toBe("story");
  });
});
