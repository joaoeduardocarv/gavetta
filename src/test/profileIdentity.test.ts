// @vitest-environment node
// Dia 3: o banco valida nome e @ quando o próprio usuário altera o perfil.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const ANA = "47000000-0000-4000-8000-000000000001";
const BIA = "47000000-0000-4000-8000-000000000002";
const SEM = "47000000-0000-4000-8000-000000000003"; // conta antiga sem @

let db: PGlite;

async function update(user: string, changes: Record<string, string | null>) {
  await actAs(db, user);
  const keys = Object.keys(changes);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  return db.query(`UPDATE public.profiles SET ${sets} WHERE id = $1 RETURNING handle, username`, [user, ...keys.map((k) => changes[k])]);
}

async function message(promise: Promise<unknown>): Promise<string> {
  try { await promise; } catch (error) { return (error as Error).message; }
  throw new Error("Era esperado que a alteração fosse recusada");
}

describe("validação do @ e do nome no perfil", () => {
  beforeAll(async () => {
    db = await createSupabaseTestDb();
    await createUser(db, ANA, "ana_maria");
    await createUser(db, BIA, "bia_souza");
    await createUser(db, SEM, "sem_arroba");
    await actAsBackend(db);
    await db.query("ALTER TABLE public.profiles DISABLE TRIGGER profiles_validate_identity");
    await db.query("UPDATE public.profiles SET handle = NULL WHERE id = $1", [SEM]);
    await db.query("ALTER TABLE public.profiles ENABLE TRIGGER profiles_validate_identity");
  }, 120_000);
  afterAll(async () => { await db?.close(); });

  it("aceita um @ válido e normaliza para minúsculas", async () => {
    const { rows } = await update(ANA, { handle: "  Ana_Cinefila " });
    expect(rows[0]).toMatchObject({ handle: "ana_cinefila" });
  });

  it("quem não tinha @ consegue escolher um", async () => {
    const { rows } = await update(SEM, { handle: "carlos_antigo" });
    expect(rows[0]).toMatchObject({ handle: "carlos_antigo" });
  });

  it("recusa @ inválido, vazio ou reservado", async () => {
    expect(await message(update(ANA, { handle: "ab" }))).toMatch(/Invalid handle/);
    expect(await message(update(ANA, { handle: "joão" }))).toMatch(/Invalid handle/);
    expect(await message(update(ANA, { handle: "ana.maria" }))).toMatch(/Invalid handle/);
    expect(await message(update(ANA, { handle: null }))).toMatch(/Invalid handle/);
    expect(await message(update(ANA, { handle: "Gavetta" }))).toMatch(/Reserved handle/);
  });

  it("não deixa repetir o @ de outra pessoa, nem com maiúsculas", async () => {
    expect(await message(update(ANA, { handle: "BIA_SOUZA" }))).toMatch(/duplicate|unique/i);
  });

  it("valida o nome e mantém o que já existia ao mudar só o nome", async () => {
    const { rows } = await update(BIA, { username: "  Bia Souza d'Ávila " });
    expect(rows[0]).toMatchObject({ username: "Bia Souza d'Ávila", handle: "bia_souza" });
    expect(await message(update(BIA, { username: "B" }))).toMatch(/Invalid username/);
    expect(await message(update(BIA, { username: "<script>" }))).toMatch(/Invalid username/);
  });

  it("ninguém altera o perfil de outra pessoa", async () => {
    await actAs(db, ANA);
    const res = await db.query("UPDATE public.profiles SET handle = 'invasao' WHERE id = $1 RETURNING id", [BIA]);
    expect(res.rows).toHaveLength(0);
  });
});
