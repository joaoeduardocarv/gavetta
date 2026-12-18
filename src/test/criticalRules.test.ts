// @vitest-environment node
// Regras críticas do produto testadas contra o schema real (todas as migrations).
// Cobre: limite do plano grátis, Gavetta+ no servidor, permissões de admin,
// concessão de cortesia (premium_grants) e isolamento entre usuários pela RLS.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const ADMIN = "00000000-0000-4000-8000-00000000000a";
const FREE = "00000000-0000-4000-8000-0000000000f1";
const OTHER = "00000000-0000-4000-8000-0000000000f2";
const PLUS_SUB = "00000000-0000-4000-8000-0000000000b1";
const GRANTEE = "00000000-0000-4000-8000-0000000000c1";

let db: PGlite;

async function rejects(promise: Promise<unknown>): Promise<{ code?: string; message: string }> {
  try {
    await promise;
  } catch (error) {
    return error as { code?: string; message: string };
  }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function isPremium(userId: string): Promise<boolean> {
  await actAsBackend(db);
  const r = await db.query<{ p: boolean }>("SELECT public.is_premium($1) AS p", [userId]);
  return r.rows[0].p;
}

beforeAll(async () => {
  db = await createSupabaseTestDb();
  for (const [id, handle] of [
    [ADMIN, "admin_teste"],
    [FREE, "gratis_teste"],
    [OTHER, "outro_teste"],
    [PLUS_SUB, "assinante_teste"],
    [GRANTEE, "cortesia_teste"],
  ]) {
    await createUser(db, id, handle);
  }
  await actAsBackend(db);
  await db.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')", [ADMIN]);
  await db.query(
    `INSERT INTO public.subscriptions (user_id, plan, payment_method, status, current_period_end)
     VALUES ($1, 'monthly', 'pix', 'active', now() + interval '20 days')`,
    [PLUS_SUB],
  );
}, 180_000);

afterAll(async () => {
  await db?.close();
});

describe("Gavetta+ é verificado no servidor", () => {
  it("is_premium reflete assinatura ativa e ausência de plano", async () => {
    expect(await isPremium(PLUS_SUB)).toBe(true);
    expect(await isPremium(FREE)).toBe(false);
  });

  it("usuário grátis não cria gaveta personalizada, mesmo chamando a API direto", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query("INSERT INTO public.user_custom_drawers (user_id, name) VALUES ($1, 'Minha')", [FREE]),
    );
    expect(error.message).toMatch(/row-level security/);
  });

  it("assinante Gavetta+ cria gaveta personalizada", async () => {
    await actAs(db, PLUS_SUB);
    const r = await db.query("INSERT INTO public.user_custom_drawers (user_id, name) VALUES ($1, 'Clássicos') RETURNING id", [
      PLUS_SUB,
    ]);
    expect(r.rows).toHaveLength(1);
  });

  it("ninguém cria gaveta em nome de outro usuário", async () => {
    await actAs(db, PLUS_SUB);
    const error = await rejects(
      db.query("INSERT INTO public.user_custom_drawers (user_id, name) VALUES ($1, 'Intrusa')", [FREE]),
    );
    expect(error.message).toMatch(/row-level security/);
  });

  it("temas extras são recusados para quem é grátis e liberados para Gavetta+", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query("UPDATE public.profiles SET theme_preference = 'cinema-noir' WHERE id = $1", [FREE]),
    );
    expect(error.message).toMatch(/PREMIUM_REQUIRED/);

    await actAs(db, PLUS_SUB);
    const r = await db.query("UPDATE public.profiles SET theme_preference = 'cinema-noir' WHERE id = $1", [PLUS_SUB]);
    expect(r.affectedRows).toBe(1);
  });

  it("assinatura cancelada vale até o fim do período e depois expira", async () => {
    await actAsBackend(db);
    await db.query(
      "UPDATE public.subscriptions SET status = 'canceled', current_period_end = now() + interval '1 day' WHERE user_id = $1",
      [PLUS_SUB],
    );
    expect(await isPremium(PLUS_SUB)).toBe(true);
    await db.query(
      "UPDATE public.subscriptions SET current_period_end = now() - interval '1 minute' WHERE user_id = $1",
      [PLUS_SUB],
    );
    expect(await isPremium(PLUS_SUB)).toBe(false);
    await db.query(
      "UPDATE public.subscriptions SET status = 'active', current_period_end = now() + interval '20 days' WHERE user_id = $1",
      [PLUS_SUB],
    );
  });
});

describe("Limite de importações por IA do plano grátis", () => {
  type Quota = { allowed: boolean; code?: string; used?: number; limit?: number };

  async function reserve(userId: string, kind: "text" | "podcast"): Promise<Quota> {
    const r = await db.query<{ r: Quota }>("SELECT public.reserve_import_usage($1, $2) AS r", [userId, kind]);
    return r.rows[0].r;
  }

  it("o cliente não chama a reserva de cota diretamente", async () => {
    await actAs(db, FREE);
    const error = await rejects(reserve(FREE, "text"));
    expect(error.message).toMatch(/permission denied/);
  });

  it("grátis: 5 importações por mês e depois IMPORT_QUOTA", async () => {
    await actAsBackend(db);
    for (let i = 1; i <= 5; i++) {
      const r = await reserve(FREE, "text");
      expect(r).toMatchObject({ allowed: true, used: i, limit: 5 });
    }
    expect(await reserve(FREE, "text")).toMatchObject({ allowed: false, code: "IMPORT_QUOTA", used: 5 });
  });

  it("grátis: transcrição de podcast é só Gavetta+", async () => {
    await actAsBackend(db);
    expect(await reserve(OTHER, "podcast")).toMatchObject({ allowed: false, code: "PODCAST_PREMIUM_ONLY" });
  });

  it("Gavetta+: sem limite mensal e com podcast", async () => {
    await actAsBackend(db);
    for (let i = 0; i < 7; i++) {
      expect((await reserve(PLUS_SUB, "text")).allowed).toBe(true);
    }
    expect((await reserve(PLUS_SUB, "podcast")).allowed).toBe(true);
  });

  it("o cliente não apaga o próprio histórico de uso para zerar a cota", async () => {
    await actAs(db, FREE);
    await db.query("DELETE FROM public.import_usage WHERE user_id = $1", [FREE]);
    await actAsBackend(db);
    const r = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.import_usage WHERE user_id = $1", [FREE]);
    expect(r.rows[0].n).toBe(5);
  });
});

describe("Permissões de admin", () => {
  const adminCalls: Array<[string, string, unknown[]]> = [
    ["admin_grant_premium", "SELECT public.admin_grant_premium($1, 'teste', '30d')", [GRANTEE]],
    ["admin_revoke_premium", "SELECT public.admin_revoke_premium($1)", [GRANTEE]],
    ["admin_user_list", "SELECT * FROM public.admin_user_list(NULL, 10)", []],
    ["admin_user_profile", "SELECT public.admin_user_profile($1)", [FREE]],
    ["admin_set_block", "SELECT public.admin_set_block($1, true, NULL)", [OTHER]],
    ["admin_send_notice", "SELECT public.admin_send_notice('Aviso', 'Mensagem', NULL)", []],
    ["admin_billing_metrics", "SELECT public.admin_billing_metrics()", []],
    ["admin_subscription_list", "SELECT * FROM public.admin_subscription_list(NULL, 10)", []],
  ];

  it.each(adminCalls)("%s recusa usuário comum", async (_name, sql, params) => {
    await actAs(db, FREE);
    const error = await rejects(db.query(sql, params));
    expect(error.message).toMatch(/not authorized|forbidden|permission denied|acesso negado|não autorizado/i);
  });

  it.each(adminCalls)("%s recusa visitante anônimo", async (_name, sql, params) => {
    await actAs(db, null);
    await rejects(db.query(sql, params));
  });

  it("usuário comum não se torna admin inserindo em user_roles", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')", [FREE]),
    );
    expect(error.message).toMatch(/row-level security|permission denied/);
  });

  it("usuário comum não se dá Gavetta+ inserindo em premium_grants", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query("INSERT INTO public.premium_grants (user_id, granted_by, reason) VALUES ($1, $1, 'eu mesmo')", [FREE]),
    );
    expect(error.message).toMatch(/row-level security|permission denied/);
    expect(await isPremium(FREE)).toBe(false);
  });

  it("usuário comum não cria assinatura para si", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query(
        "INSERT INTO public.subscriptions (user_id, plan, payment_method, status) VALUES ($1, 'monthly', 'pix', 'active')",
        [FREE],
      ),
    );
    expect(error.message).toMatch(/row-level security|permission denied/);
  });

  it("admin concede cortesia, o usuário vira Gavetta+ e a revogação desfaz", async () => {
    expect(await isPremium(GRANTEE)).toBe(false);
    await actAs(db, ADMIN);
    const granted = await db.query<{ id: string }>("SELECT public.admin_grant_premium($1, 'Parceria', '30d') AS id", [
      GRANTEE,
    ]);
    expect(granted.rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await isPremium(GRANTEE)).toBe(true);

    await actAs(db, ADMIN);
    await db.query("SELECT public.admin_revoke_premium($1, 'Fim da parceria')", [GRANTEE]);
    expect(await isPremium(GRANTEE)).toBe(false);
  });

  it("admin não concede cortesia a si mesmo nem com validade inválida", async () => {
    await actAs(db, ADMIN);
    expect((await rejects(db.query("SELECT public.admin_grant_premium($1, 'eu', '30d')", [ADMIN]))).message).toMatch(
      /si mesmo/,
    );
    expect(
      (await rejects(db.query("SELECT public.admin_grant_premium($1, 'teste', '10y')", [GRANTEE]))).message,
    ).toMatch(/Validade inválida/);
  });

  it("cortesia expirada deixa de valer", async () => {
    await actAsBackend(db);
    await db.query(
      "INSERT INTO public.premium_grants (user_id, granted_by, reason, expires_at) VALUES ($1, $2, 'antiga', now() - interval '1 day')",
      [OTHER, ADMIN],
    );
    expect(await isPremium(OTHER)).toBe(false);
  });
});

describe("Isolamento entre usuários (RLS)", () => {
  beforeAll(async () => {
    await actAsBackend(db);
    await db.query(
      `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
       VALUES ($1, 'watched', '603', 'movie', '{"title":"Matrix"}')`,
      [OTHER],
    );
    await db.query(
      "INSERT INTO public.notifications (user_id, type, title, message) VALUES ($1, 'activity', 'Oi', 'Privada')",
      [OTHER],
    );
  });

  it("um usuário não lê itens, notificações nem assinatura de outro", async () => {
    await actAs(db, FREE);
    for (const table of ["user_drawer_assignments", "notifications", "subscriptions", "user_custom_drawers", "import_usage"]) {
      const r = await db.query(`SELECT 1 FROM public.${table} WHERE user_id <> $1`, [FREE]);
      expect(r.rows, table).toHaveLength(0);
    }
  });

  it("um usuário não altera nem apaga itens de outro", async () => {
    await actAs(db, FREE);
    const upd = await db.query("UPDATE public.user_drawer_assignments SET rating = 1 WHERE user_id = $1", [OTHER]);
    const del = await db.query("DELETE FROM public.user_drawer_assignments WHERE user_id = $1", [OTHER]);
    expect(upd.affectedRows).toBe(0);
    expect(del.affectedRows).toBe(0);

    await actAsBackend(db);
    const r = await db.query<{ rating: number | null }>(
      "SELECT rating FROM public.user_drawer_assignments WHERE user_id = $1",
      [OTHER],
    );
    expect(r.rows).toEqual([{ rating: null }]);
  });

  it("um usuário não grava item em nome de outro", async () => {
    await actAs(db, FREE);
    const error = await rejects(
      db.query(
        `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
         VALUES ($1, 'watched', '550', 'movie', '{}')`,
        [OTHER],
      ),
    );
    expect(error.message).toMatch(/row-level security/);
  });

  it("um usuário não muda o perfil de outro", async () => {
    await actAs(db, FREE);
    const r = await db.query("UPDATE public.profiles SET username = 'hackeado' WHERE id = $1", [OTHER]);
    expect(r.affectedRows).toBe(0);
  });

  it("visitante anônimo não lê dados privados", async () => {
    await actAs(db, null);
    for (const table of ["user_drawer_assignments", "notifications", "subscriptions", "premium_grants", "user_roles"]) {
      const r = await db.query(`SELECT 1 FROM public.${table}`).catch(() => ({ rows: [] }));
      expect(r.rows, table).toHaveLength(0);
    }
  });
});
