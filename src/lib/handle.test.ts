import { describe, expect, it } from "vitest";
import { cleanHandleInput, handleError, publicProfilePath } from "./handle";

describe("regras do @", () => {
  it("aceita o que o cadastro aceita", () => {
    expect(handleError("maria_silva")).toBeNull();
    expect(handleError("@Maria_Silva ")).toBeNull();
    expect(cleanHandleInput("@@Maria_Silva ")).toBe("maria_silva");
  });
  it("recusa tamanho, acento, ponto e espaço", () => {
    expect(handleError("ab")).toMatch(/pelo menos 3/);
    expect(handleError("a".repeat(31))).toMatch(/no máximo 30/);
    expect(handleError("joão")).toMatch(/sem acento/);
    expect(handleError("joao.silva")).toMatch(/sem acento/);
    expect(handleError("joao silva")).toMatch(/sem acento/);
  });
  it("recusa @ que imita o Gavetta", () => {
    expect(handleError("gavetta")).toMatch(/reservado/);
    expect(handleError("@Suporte")).toMatch(/reservado/);
  });
  it("o link do perfil usa o @", () => {
    expect(publicProfilePath("maria_silva")).toBe("/u/maria_silva");
  });
});
