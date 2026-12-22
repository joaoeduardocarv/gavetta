import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedLocal } from "./localCache";

describe("cache local do Em Alta", () => {
  beforeEach(() => localStorage.clear());

  it("reaproveita dentro do prazo e busca de novo depois", async () => {
    const load = vi.fn(async () => ["a"]);
    expect(await cachedLocal("t", 1000, load, 0)).toEqual(["a"]);
    expect(await cachedLocal("t", 1000, load, 999)).toEqual(["a"]);
    expect(load).toHaveBeenCalledTimes(1);
    await cachedLocal("t", 1000, load, 1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("não guarda quando a busca falha", async () => {
    await expect(cachedLocal("e", 1000, async () => { throw new Error("x"); }, 0)).rejects.toThrow("x");
    const load = vi.fn(async () => 1);
    await cachedLocal("e", 1000, load, 1);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
