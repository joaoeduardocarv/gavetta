// Banco de teste com o schema real: esqueleto do Supabase + todas as migrations
// (supabase/migrations e drizzle/migrations, em ordem), executado no PGlite.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();

function migrationFiles(): string[] {
  const supa = readdirSync(join(ROOT, "supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => join(ROOT, "supabase/migrations", f));
  const drizzle = readdirSync(join(ROOT, "drizzle/migrations"))
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort()
    .map((f) => join(ROOT, "drizzle/migrations", f));
  return [...supa, ...drizzle];
}

export async function createSupabaseTestDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto, uuid_ossp } });
  await db.exec(`CREATE SCHEMA IF NOT EXISTS extensions;
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;`);
  await db.exec(readFileSync(join(ROOT, "src/test/supabaseBootstrap.sql"), "utf8"));
  for (const file of migrationFiles()) {
    // pg_cron e pg_net não existem no PGlite; o esqueleto já cria stubs deles.
    const sql = readFileSync(file, "utf8").replace(
      /^\s*CREATE EXTENSION IF NOT EXISTS (pg_cron|pg_net)[^;]*;/gim,
      "-- stub: $&",
    );
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Falha ao aplicar ${file}: ${(error as Error).message}`);
    }
  }
  return db;
}

/** Executa como um usuário autenticado (role authenticated + auth.uid()). */
export async function actAs(db: PGlite, userId: string | null): Promise<void> {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
  await db.query("SELECT set_config('request.jwt.claim.role', $1, false)", [userId ? "authenticated" : "anon"]);
  await db.exec(userId ? "SET ROLE authenticated" : "SET ROLE anon");
}

/** Volta ao papel de superusuário (equivale ao backend/migrations). */
export async function actAsBackend(db: PGlite): Promise<void> {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  await db.query("SELECT set_config('request.jwt.claim.role', 'service_role', false)");
}

/** Cria um usuário no Auth simulado (o gatilho handle_new_user cria o perfil). */
export async function createUser(db: PGlite, id: string, handle: string): Promise<void> {
  await actAsBackend(db);
  await db.query(
    "INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, $3)",
    [id, `${handle}@gmail.com`, JSON.stringify({ username: handle, handle })],
  );
  await db.query(
    "INSERT INTO public.profiles (id, username, handle) VALUES ($1, $2, $2) ON CONFLICT (id) DO NOTHING",
    [id, handle],
  );
}
