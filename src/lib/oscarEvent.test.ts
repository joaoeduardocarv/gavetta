import { describe, expect, it } from "vitest";
import { canEditBallot, oscarEntryHint, oscarPhase, oscarPhaseLabel, pointsLabel } from "./oscarEvent";

const NOW = Date.parse("2027-02-01T12:00:00Z");
const future = "2027-03-14T23:00:00Z";
const past = "2027-01-01T00:00:00Z";

describe("fases do Meu Oscar", () => {
  it("aberto vira travado sozinho quando passa a hora da trava", () => {
    expect(oscarPhase({ status: "open", locks_at: future }, NOW)).toBe("open");
    expect(oscarPhase({ status: "open", locks_at: past }, NOW)).toBe("locked");
    expect(oscarPhase({ status: "finished", locks_at: past }, NOW)).toBe("finished");
    expect(oscarPhase({ status: "qualquer", locks_at: null }, NOW)).toBe("draft");
  });

  it("só dá para mexer na cédula antes da trava, com o evento aberto (ou prévia do admin)", () => {
    expect(canEditBallot({ status: "open", locks_at: future }, NOW)).toBe(true);
    expect(canEditBallot({ status: "draft", locks_at: future }, NOW)).toBe(true);
    expect(canEditBallot({ status: "open", locks_at: past }, NOW)).toBe(false);
    expect(canEditBallot({ status: "draft", locks_at: past }, NOW)).toBe(false);
    expect(canEditBallot({ status: "locked", locks_at: future }, NOW)).toBe(false);
    expect(canEditBallot({ status: "finished", locks_at: null }, NOW)).toBe(false);
  });

  it("rótulos em português para cada fase", () => {
    expect(oscarPhaseLabel({ status: "open", locks_at: future, mode: "predictions" }, NOW)).toBe("Esquenta");
    expect(oscarPhaseLabel({ status: "open", locks_at: future, mode: "official" }, NOW)).toBe("Valendo");
    expect(oscarPhaseLabel({ status: "open", locks_at: past, mode: "official" }, NOW)).toBe("Cédulas travadas");
    expect(oscarEntryHint({ status: "finished", locks_at: past, mode: "official" }, NOW)).toBe("Veja o resultado do bolão");
    expect(oscarEntryHint({ status: "draft", locks_at: future, mode: "predictions" }, NOW)).toBe("Prévia só sua");
    expect(pointsLabel(1)).toBe("1 ponto");
    expect(pointsLabel(0)).toBe("0 pontos");
  });
});
