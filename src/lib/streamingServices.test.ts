import { describe, expect, it } from "vitest";
import { isInMyStreamings, STREAMING_SERVICES, streamingArrivals } from "./streamingServices";
const netflix = { provider_id: 8, provider_name: "Netflix", logo_path: "/logo.png", display_priority: 0 };
describe("meus streamings", () => {
  it("inclui título com assinatura no serviço escolhido", () => expect(isInMyStreamings({ flatrate: [netflix] }, [8])).toBe(true));
  it("não inclui aluguel ou compra", () => expect(isInMyStreamings({ rent: [netflix], buy: [netflix] }, [8])).toBe(false));
  it("não inclui serviço que não foi escolhido", () => expect(isInMyStreamings({ flatrate: [netflix] }, [119])).toBe(false));
  it("oferece os nove serviços solicitados com IDs TMDB distintos", () => expect(STREAMING_SERVICES.map(p => p.id)).toEqual([8,119,1899,337,307,350,531,11,283]));
  it("preserva destinos individuais do aviso agrupado", () => {
    const arrivals = [{ production_id: "movie-1", title: "Filme", provider_id: 8, provider_name: "Netflix" }, { production_id: "tv-2", title: "Série", provider_id: 119, provider_name: "Prime Video" }];
    expect(streamingArrivals({ arrivals }).map(a => a.production_id)).toEqual(["movie-1", "tv-2"]);
  });
});