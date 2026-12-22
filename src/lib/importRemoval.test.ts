import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAN_COMPARISON, PREMIUM_BENEFITS, getPremiumCopy } from "./premiumCopy";

// A importação por link foi retirada em 22/12/2026 (docs/plano-revisao.md, Dia 1).
// Estes testes impedem que ela volte a ser anunciada ou a gastar IA sem uma decisão nova.
const read = (path: string) => readFileSync(path, "utf8");
const IMPORT_COPY = /importa(ç|c)(ã|a)o por ia|importações por ia|transcrição de podcast|importar sem o limite/i;

describe("importação por link retirada", () => {
  it("não aparece entre os benefícios nem no comparativo do Gavetta+", () => {
    expect(PREMIUM_BENEFITS.some((b) => (b.feature as string) === "import")).toBe(false);
    expect(PLAN_COMPARISON.some((row) => IMPORT_COPY.test(row.label))).toBe(false);
    expect(getPremiumCopy("import_podcast").title).not.toMatch(/podcast/i);
  });

  it("não é anunciada na página Gavetta+, na página inicial nem nos termos", () => {
    for (const file of ["src/pages/GavettaPlus.tsx", "src/components/landing/LaunchWelcome.tsx", "src/pages/LegalPage.tsx"]) {
      expect(read(file)).not.toMatch(IMPORT_COPY);
    }
  });

  it("a rota /import só redireciona para o início", () => {
    expect(read("src/App.tsx")).toMatch(/path="\/import" element={<Navigate to="\/" replace \/>}/);
    expect(existsSync("src/pages/ImportPage.tsx")).toBe(false);
  });

  it("as funções do servidor respondem 410 sem ler links nem chamar IA", () => {
    for (const fn of ["extract-titles", "transcribe-episode"]) {
      const code = read(`supabase/functions/${fn}/index.ts`);
      expect(code).toMatch(/status: 410/);
      expect(code).not.toMatch(/LOVABLE_API_KEY|ai\.gateway|fetch\(|createClient/);
    }
    expect(existsSync("supabase/functions/_shared/importCore.ts")).toBe(false);
  });
});
