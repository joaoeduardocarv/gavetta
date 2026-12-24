import { describe, expect, it } from "vitest";
import {
  brandChanges,
  episodeCode,
  episodeToAnnounce,
  isFirstCheck,
  seasonToAnnounce,
  serviceBrand,
  shouldSendArrivalAlert,
  withinCooldown,
} from "../../supabase/functions/check-content-updates/updateRules";
import { formatRelativeDate } from "./utils";

// Horários de verificação reais (UTC): 00:09 = 21:09 de Brasília do dia anterior; 12:09 = 09:09.
const at = (iso: string) => Date.parse(iso);
const flat = (...names: string[]) => ({ flatrate: names.map((provider_name, i) => ({ provider_id: i + 1, provider_name })) });

describe("episódio novo (Dia 2: avisos pararam em 27/07/2026)", () => {
  it("avisa no dia da estreia mesmo com o TMDB ainda mostrando o episódio anterior como o último", () => {
    // Signal: verificação de 21/12 às 09h (BRT). last_episode_to_air ainda era o E05 de 15/12.
    const last = { season_number: 2, episode_number: 5, air_date: "2026-12-15" };
    const next = { season_number: 2, episode_number: 6, air_date: "2026-12-21", name: "Episódio 6" };
    const ep = episodeToAnnounce([last, next, next], { season: 2, episode: 5 }, at("2026-12-21T12:09:00Z"));
    expect(ep).toMatchObject({ season: 2, episode: 6, daysAgo: 0 });
  });

  it("avisa quando o TMDB só atualiza no dia seguinte (antes o episódio era perdido)", () => {
    // Dexter: Ressurreição S02E08 (20/12) só apareceu como último episódio depois.
    const last = { season_number: 2, episode_number: 8, air_date: "2026-12-20" };
    const ep = episodeToAnnounce([last, null, null], { season: 2, episode: 7 }, at("2026-12-21T12:09:00Z"));
    expect(ep).toMatchObject({ season: 2, episode: 8, daysAgo: 1 });
  });

  it("não avisa de novo o mesmo episódio nem episódios antigos", () => {
    const last = { season_number: 2, episode_number: 8, air_date: "2026-12-20" };
    expect(episodeToAnnounce([last], { season: 2, episode: 8 }, at("2026-12-21T00:09:00Z"))).toBeNull();
    const old = { season_number: 2, episode_number: 5, air_date: "2026-12-15" };
    expect(episodeToAnnounce([old], undefined, at("2026-12-21T12:09:00Z"))).toBeNull();
  });

  it("não anuncia episódio que ainda não saiu no Brasil (rodada das 21h já é o dia seguinte em UTC)", () => {
    const next = { season_number: 2, episode_number: 9, air_date: "2026-12-27" };
    // 27/12 00:09 UTC = 26/12 21:09 em Brasília: ainda falta um dia.
    expect(episodeToAnnounce([next], { season: 2, episode: 8 }, at("2026-12-27T00:09:00Z"))).toBeNull();
    expect(episodeToAnnounce([next], { season: 2, episode: 8 }, at("2026-12-27T12:09:00Z"))).toMatchObject({ episode: 9, daysAgo: 0 });
  });

  it("ignora dados incompletos do TMDB", () => {
    expect(episodeToAnnounce([{ season_number: 2, episode_number: null, air_date: "2026-12-21" }], undefined, at("2026-12-21T12:00:00Z"))).toBeNull();
    expect(episodeToAnnounce([{ season_number: 2, episode_number: 3, air_date: null }], undefined, at("2026-12-21T12:00:00Z"))).toBeNull();
    expect(episodeCode(2, 8)).toBe("S02E08");
  });
});

describe("temporada nova", () => {
  const seasons = [
    { season_number: 0, air_date: "2015-01-01" },
    { season_number: 1, air_date: "2016-01-22" },
    { season_number: 2, air_date: "2026-11-30" },
  ];

  it("não diz que a temporada 1 de uma série antiga 'já está disponível' (aviso falso visto em produção)", () => {
    expect(seasonToAnnounce(seasons, undefined, at("2026-12-09T06:00:00Z"))).toBeNull();
  });

  it("avisa a temporada que estreou hoje, mesmo se ela já estava anunciada no TMDB", () => {
    const withS3 = [...seasons, { season_number: 3, air_date: "2027-01-10" }];
    expect(seasonToAnnounce(withS3, undefined, at("2027-01-09T12:00:00Z"))).toBeNull();
    expect(seasonToAnnounce(withS3, undefined, at("2027-01-10T12:00:00Z"))).toMatchObject({ season: 3, daysAgo: 0 });
    expect(seasonToAnnounce(withS3, 3, at("2027-01-11T12:00:00Z"))).toBeNull();
  });
});

describe("disponibilidade em streaming", () => {
  it("variações do mesmo serviço contam como um só", () => {
    expect(serviceBrand("Netflix Standard with Ads")).toBe("Netflix");
    expect(serviceBrand("Amazon Prime Video with Ads")).toBe("Prime Video");
    expect(serviceBrand("Paramount+ Amazon Channel")).toBe("Paramount+");
    expect(serviceBrand("Paramount Plus Apple TV channel")).toBe("Paramount+");
    expect(serviceBrand("Paramount Plus Premium")).toBe("Paramount+");
    expect(serviceBrand("Claro tv+")).toBe("Claro tv+");
    expect(serviceBrand("Tencent Video")).toBe("Tencent Video");
  });

  it("entrada de um plano com anúncios não gera aviso; serviço novo, sim", () => {
    expect(brandChanges(flat("Netflix"), flat("Netflix", "Netflix Standard with Ads"))).toEqual({ added: [], removed: [] });
    expect(brandChanges(flat("Netflix"), flat("Netflix", "Max"))).toEqual({ added: ["Max"], removed: [] });
    expect(brandChanges(flat("Claro tv+"), null)).toEqual({ added: [], removed: ["Claro tv+"] });
  });

  it("o mesmo serviço não gera aviso de novo por 14 dias (Claro tv+ piscando)", () => {
    expect(withinCooldown(undefined, "2026-12-14")).toBe(false);
    expect(withinCooldown("2026-12-11", "2026-12-14")).toBe(true);
    expect(withinCooldown("2026-12-11", "2026-12-24")).toBe(true);
    expect(withinCooldown("2026-12-11", "2026-12-25")).toBe(false);
  });

  it("a primeira verificação de um título só registra o estado", () => {
    expect(isFirstCheck(null)).toBe(true);
    expect(isFirstCheck({ number_of_seasons: 2 })).toBe(true);
    expect(isFirstCheck({ _last_update_check: "2026-12-22T00:09:00Z" })).toBe(false);
  });
});

describe("chegada para compra", () => {
  it("decide o aviso com o histórico anterior, antes de registrar a chegada de hoje", () => {
    const alertLog: Record<string, string> = {};
    const shouldAlert = shouldSendArrivalAlert(true, false, alertLog.buy, "2026-12-24");
    alertLog.buy = "2026-12-24";

    expect(shouldAlert).toBe(true);
    expect(shouldSendArrivalAlert(true, false, alertLog.buy, "2026-12-24")).toBe(false);
  });

  it("não avisa na primeira leitura nem repete dentro de 14 dias", () => {
    expect(shouldSendArrivalAlert(true, true, undefined, "2026-12-24")).toBe(false);
    expect(shouldSendArrivalAlert(true, false, "2026-12-11", "2026-12-24")).toBe(false);
    expect(shouldSendArrivalAlert(true, false, "2026-12-10", "2026-12-24")).toBe(true);
  });
});

describe("datas nos avisos", () => {
  const now = new Date(2026, 11, 22, 10, 0); // 22/12/2026, 10h no fuso do aparelho

  it("escreve 'estreia hoje' e 'estreia amanhã', sem 'em hoje'", () => {
    expect(formatRelativeDate("Signal S02E06 estreia em %%2026-12-22%%.", now)).toBe("Signal S02E06 estreia hoje.");
    expect(formatRelativeDate("Duna chega aos cinemas em %%2026-12-23%%.", now)).toBe("Duna chega aos cinemas amanhã.");
    expect(formatRelativeDate("A temporada 3 de X estreia em %%2026-12-29%%.", now)).toBe("A temporada 3 de X estreia em 7 dias.");
  });

  it("não volta um dia nas datas passadas ou distantes", () => {
    expect(formatRelativeDate("FBI S09E10 estreia em %%2026-12-14%%.", now)).toBe("FBI S09E10 estreia em 14/12/2026.");
    expect(formatRelativeDate("Estreia em %%2027-03-01%%", now)).toBe("Estreia em 01/03/2027");
  });

  it("mantém mensagens sem data", () => {
    expect(formatRelativeDate("Amizade aceita", now)).toBe("Amizade aceita");
  });
});
