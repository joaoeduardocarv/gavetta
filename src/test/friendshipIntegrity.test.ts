// @vitest-environment node
// Dia 4: integridade das amizades e dos avisos sociais (migration 0048).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const ANA = "48000000-0000-4000-8000-000000000001";
const BIA = "48000000-0000-4000-8000-000000000002";
const CAIO = "48000000-0000-4000-8000-000000000003";
const SUSP = "48000000-0000-4000-8000-000000000004"; // conta suspensa

let db: PGlite;

async function rejects(promise: Promise<unknown>): Promise<string> {
  try { await promise; } catch (error) { return (error as Error).message; }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function request(from: string, to: string) {
  await actAs(db, from);
  return db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending') RETURNING id", [from, to]);
}

async function friendRequestNotices(user: string): Promise<number> {
  await actAsBackend(db);
  const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.notifications WHERE user_id = $1 AND type = 'friend_request'", [user]);
  return rows[0].n;
}

async function rowsBetween(a: string, b: string) {
  await actAsBackend(db);
  const { rows } = await db.query<{ status: string }>(
    "SELECT status FROM public.friendships WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)", [a, b]);
  return rows;
}

describe("amizades", () => {
  beforeAll(async () => {
    db = await createSupabaseTestDb();
    for (const [id, h] of [[ANA, "ana"], [BIA, "bia"], [CAIO, "caio"], [SUSP, "suspenso"]] as const) await createUser(db, id, h);
    await actAsBackend(db);
    await db.query("INSERT INTO public.account_blocks (user_id, reason, blocked_by) VALUES ($1, 'teste', $2)", [SUSP, ANA]);
  }, 120_000);
  afterAll(async () => { await db?.close(); });

  it("não deixa pedir amizade a si mesmo", async () => {
    expect(await rejects(request(ANA, ANA))).toMatch(/friendships_not_self/);
  });

  it("pedir de volta a quem já pediu vira aceite, sem duplicar", async () => {
    await request(ANA, BIA);
    expect(await friendRequestNotices(BIA)).toBe(1);
    const res = await request(BIA, ANA);
    expect(res.rows).toHaveLength(0);
    expect(await rowsBetween(ANA, BIA)).toEqual([{ status: "accepted" }]);
    await actAsBackend(db);
    const { rows } = await db.query("SELECT type FROM public.notifications WHERE user_id = $1 AND type = 'friend_accepted'", [ANA]);
    expect(rows).toHaveLength(1);
  });

  it("amigos não conseguem criar um segundo vínculo", async () => {
    expect(await rejects(request(ANA, BIA))).toMatch(/duplicate|unique/i);
  });

  it("cancelar o pedido apaga o aviso não lido, e reenviar no mesmo dia gera só 1 aviso", async () => {
    const { rows } = await request(CAIO, ANA);
    expect(await friendRequestNotices(ANA)).toBe(1);
    await actAs(db, CAIO);
    await db.query("DELETE FROM public.friendships WHERE id = $1", [(rows[0] as { id: string }).id]);
    expect(await friendRequestNotices(ANA)).toBe(0);
    // Ana viu o pedido de novo e recusou; Caio insiste no mesmo dia.
    const again = await request(CAIO, ANA);
    await actAsBackend(db);
    await db.query("UPDATE public.notifications SET is_read = true WHERE user_id = $1", [ANA]);
    await actAs(db, ANA);
    await db.query("DELETE FROM public.friendships WHERE id = $1", [(again.rows[0] as { id: string }).id]);
    await request(CAIO, ANA);
    expect(await friendRequestNotices(ANA)).toBe(1);
  });

  it("conta suspensa não gera aviso nem aparece na busca", async () => {
    const before = await friendRequestNotices(CAIO);
    await request(SUSP, CAIO);
    expect(await friendRequestNotices(CAIO)).toBe(before);
    await actAs(db, BIA);
    const { rows } = await db.query<{ handle: string }>("SELECT handle FROM public.search_profiles_by_handle('susp')");
    expect(rows).toHaveLength(0);
  });

  it("busca por @ ignora o @ e trata _ como letra, com o exato primeiro", async () => {
    await actAs(db, BIA);
    const { rows } = await db.query<{ handle: string }>("SELECT handle FROM public.search_profiles_by_handle('@an')");
    expect(rows.map((r) => r.handle)).toEqual(["ana"]);
    const underscore = await db.query("SELECT handle FROM public.search_profiles_by_handle('a_')");
    expect(underscore.rows).toHaveLength(0);
  });
});
