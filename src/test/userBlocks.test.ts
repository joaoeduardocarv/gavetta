// @vitest-environment node
// Dia 4: bloqueio entre usuários (migration 0049).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const ANA = "49000000-0000-4000-8000-000000000001"; // bloqueia o Beto
const BETO = "49000000-0000-4000-8000-000000000002";
const CAIO = "49000000-0000-4000-8000-000000000003"; // terceiro, não afetado

let db: PGlite;
let drawerAna = "";
let drawerBeto = "";

async function rejects(promise: Promise<unknown>): Promise<string> {
  try { await promise; } catch (error) { return (error as Error).message; }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function count(sql: string, params: unknown[] = []): Promise<number> {
  await actAsBackend(db);
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, params);
  return rows[0].n;
}

async function befriend(a: string, b: string) {
  await actAs(db, a);
  const { rows } = await db.query<{ id: string }>("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending') RETURNING id", [a, b]);
  await actAs(db, b);
  await db.query("UPDATE public.friendships SET status = 'accepted' WHERE id = $1", [rows[0].id]);
}

describe("bloqueio entre usuários", () => {
  beforeAll(async () => {
    db = await createSupabaseTestDb();
    for (const [id, h] of [[ANA, "ana_b"], [BETO, "beto_b"], [CAIO, "caio_b"]] as const) await createUser(db, id, h);
    await befriend(ANA, BETO);
    await befriend(ANA, CAIO);
    await actAsBackend(db);
    drawerAna = (await db.query<{ id: string }>("INSERT INTO public.user_custom_drawers (user_id, name, visibility) VALUES ($1, 'Da Ana', 'public') RETURNING id", [ANA])).rows[0].id;
    drawerBeto = (await db.query<{ id: string }>("INSERT INTO public.user_custom_drawers (user_id, name, visibility) VALUES ($1, 'Do Beto', 'public') RETURNING id", [BETO])).rows[0].id;
    await db.query("INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'accepted')", [drawerAna, BETO, ANA]);
    await db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2), ($3, $4)", [BETO, drawerAna, ANA, drawerBeto]);
    await db.query("INSERT INTO public.notifications (user_id, related_user_id, type, title) VALUES ($1, $2, 'activity_like', 'curtiu')", [ANA, BETO]);
  }, 120_000);
  afterAll(async () => { await db?.close(); });

  it("ninguém grava na tabela de bloqueios diretamente", async () => {
    await actAs(db, BETO);
    expect(await rejects(db.query("INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ($1, $2)", [BETO, ANA]))).toMatch(/permission|denied/i);
  });

  it("bloquear desfaz amizade, gavetta compartilhada, seguidas e avisos não lidos", async () => {
    await actAs(db, ANA);
    await db.query("SELECT public.block_user($1)", [BETO]);
    expect(await count("public.friendships WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)", [ANA, BETO])).toBe(0);
    expect(await count("public.shared_drawer_members WHERE user_id = $1", [BETO])).toBe(0);
    expect(await count("public.drawer_follows WHERE user_id IN ($1, $2)", [ANA, BETO])).toBe(0);
    expect(await count("public.notifications WHERE user_id = $1 AND related_user_id = $2", [ANA, BETO])).toBe(0);
    // A amizade com o Caio continua.
    expect(await count("public.friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)", [CAIO])).toBe(1);
  });

  it("nenhum dos dois consegue pedir amizade nem convidar o outro", async () => {
    await actAs(db, BETO);
    expect(await rejects(db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending')", [BETO, ANA]))).toMatch(/not allowed/);
    await actAs(db, ANA);
    expect(await rejects(db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending')", [ANA, BETO]))).toMatch(/not allowed/);
    await actAsBackend(db);
    expect(await rejects(db.query("INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')", [drawerAna, BETO, ANA]))).toMatch(/not allowed/);
  });

  it("um some da busca do outro, nos dois sentidos", async () => {
    await actAs(db, BETO);
    expect((await db.query("SELECT 1 FROM public.search_profiles_by_handle('ana_b')")).rows).toHaveLength(0);
    await actAs(db, ANA);
    expect((await db.query("SELECT 1 FROM public.search_profiles_by_handle('beto_b')")).rows).toHaveLength(0);
    expect((await db.query("SELECT 1 FROM public.search_profiles_by_handle('caio_b')")).rows).toHaveLength(1);
  });

  it("não há avisos entre os dois", async () => {
    await actAsBackend(db);
    await db.query("SELECT public.write_event_notification($1, $2, 'recommendation', 't', 'm', NULL, NULL, 'teste:bloq', '{}'::jsonb)", [ANA, BETO]);
    expect(await count("public.notifications WHERE user_id = $1 AND related_user_id = $2", [ANA, BETO])).toBe(0);
  });

  it("só quem bloqueou vê a lista, e o bloqueado não sabe", async () => {
    await actAs(db, ANA);
    const mine = await db.query<{ handle: string }>("SELECT handle FROM public.my_blocked_users()");
    expect(mine.rows.map((r) => r.handle)).toEqual(["beto_b"]);
    await actAs(db, BETO);
    expect((await db.query("SELECT * FROM public.user_blocks")).rows).toHaveLength(0);
    expect((await db.query("SELECT * FROM public.my_blocked_users()")).rows).toHaveLength(0);
  });

  it("não dá para bloquear a si mesmo", async () => {
    await actAs(db, ANA);
    expect(await rejects(db.query("SELECT public.block_user($1)", [ANA]))).toMatch(/Invalid user/);
  });

  it("desbloquear libera um novo pedido (a amizade não volta sozinha)", async () => {
    await actAs(db, ANA);
    await db.query("SELECT public.unblock_user($1)", [BETO]);
    expect(await count("public.friendships WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)", [ANA, BETO])).toBe(0);
    await actAs(db, BETO);
    const { rows } = await db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'pending') RETURNING id", [BETO, ANA]);
    expect(rows).toHaveLength(1);
  });
});
