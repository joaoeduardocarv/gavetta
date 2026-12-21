// @vitest-environment node
// Gavettas, Fase 1: quem vê cada gaveta, página por link, convites para editar
// e Coleções Gavetta. Roda contra o schema real (todas as migrations).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const OWNER = "10000000-0000-4000-8000-000000000001"; // Gavetta+
const FRIEND = "10000000-0000-4000-8000-000000000002"; // grátis, amigo do OWNER
const STRANGER = "10000000-0000-4000-8000-000000000003"; // grátis, sem relação
const EXPIRED = "10000000-0000-4000-8000-000000000004"; // ex-assinante com gaveta antiga
const ADMIN = "10000000-0000-4000-8000-000000000005";

let db: PGlite;
const drawers: Record<string, { id: string; slug: string }> = {};

async function rejects(promise: Promise<unknown>): Promise<{ message: string }> {
  try {
    await promise;
  } catch (error) {
    return error as { message: string };
  }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function backendCreateDrawer(key: string, userId: string, visibility: string) {
  await actAsBackend(db);
  const r = await db.query<{ id: string; public_slug: string }>(
    "INSERT INTO public.user_custom_drawers (user_id, name, visibility) VALUES ($1, $2, $3) RETURNING id, public_slug",
    [userId, `Gaveta ${key}`, visibility],
  );
  drawers[key] = { id: r.rows[0].id, slug: r.rows[0].public_slug };
  await db.query(
    `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data, rating, comment)
     VALUES ($1, $2, $3, 'movie', $4, 5, 'comentário pessoal')`,
    [userId, drawers[key].id, `movie-${key.length}00`, JSON.stringify({ title: `Filme ${key}`, posterUrl: "https://x/p.jpg", type: "movie", genres: ["Drama"] })],
  );
  return drawers[key];
}

async function visibleItemTitles(viewer: string, owner: string): Promise<string[]> {
  await actAs(db, viewer);
  const r = await db.query<{ t: string }>(
    "SELECT production_data->>'title' AS t FROM public.user_drawer_assignments WHERE user_id = $1 ORDER BY 1",
    [owner],
  );
  return r.rows.map((x) => x.t);
}

type DrawerPage = { name: string; is_owner: boolean; is_member: boolean; can_edit: boolean; items: Array<Record<string, unknown>> } | null;

async function page(viewer: string | null, slug: string): Promise<DrawerPage> {
  await actAs(db, viewer);
  const r = await db.query<{ p: DrawerPage }>("SELECT public.get_drawer_page($1) AS p", [slug]);
  return r.rows[0].p;
}

beforeAll(async () => {
  db = await createSupabaseTestDb();
  for (const [id, handle] of [
    [OWNER, "dono_teste"],
    [FRIEND, "amigo_teste"],
    [STRANGER, "estranho_teste"],
    [EXPIRED, "expirado_teste"],
    [ADMIN, "admin_gaveta"],
  ]) {
    await createUser(db, id, handle);
  }
  await actAsBackend(db);
  await db.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')", [ADMIN]);
  await db.query("INSERT INTO public.premium_grants (user_id, granted_by, reason) VALUES ($1, $2, 'teste')", [OWNER, ADMIN]);
  await db.query(
    "INSERT INTO public.premium_grants (user_id, granted_by, reason, expires_at) VALUES ($1, $2, 'antiga', now() - interval '1 day')",
    [EXPIRED, ADMIN],
  );
  await db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [OWNER, FRIEND]);
  await db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [EXPIRED, FRIEND]);
  await db.query("UPDATE public.profiles SET is_public = true WHERE id = $1", [OWNER]);
  await db.query(
    `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
     VALUES ($1, 'watched', 'movie-1', 'movie', '{"title":"Padrão"}')`,
    [OWNER],
  );
  await backendCreateDrawer("pub", OWNER, "public");
  await backendCreateDrawer("amigos", OWNER, "friends");
  await backendCreateDrawer("priv", OWNER, "private");
  await backendCreateDrawer("antiga", EXPIRED, "friends");
}, 180_000);

afterAll(async () => {
  await db?.close();
});

describe("Quem vê cada gaveta", () => {
  it("gavetas existentes continuam visíveis para amigos e ganham um link aleatório", async () => {
    await actAsBackend(db);
    await db.query("INSERT INTO public.user_custom_drawers (user_id, name) VALUES ($1, 'Sem escolha')", [OWNER]);
    const r = await db.query<{ visibility: string; public_slug: string }>(
      "SELECT visibility, public_slug FROM public.user_custom_drawers WHERE name = 'Sem escolha'",
    );
    expect(r.rows[0].visibility).toBe("friends");
    expect(r.rows[0].public_slug).toMatch(/^[0-9a-f]{12}$/);
  });

  it("amigo vê itens de gavetas padrão, públicas e de amigos, mas não de 'Só eu'", async () => {
    expect(await visibleItemTitles(FRIEND, OWNER)).toEqual(["Filme amigos", "Filme pub", "Padrão"]);
  });

  it("quem não é amigo, num perfil público, vê só gavetas padrão e públicas", async () => {
    expect(await visibleItemTitles(STRANGER, OWNER)).toEqual(["Filme pub", "Padrão"]);
  });

  it("Gavetta+ torna a gaveta pública; sem o plano, só 'Só eu' ou 'Amigos'", async () => {
    await actAs(db, EXPIRED);
    const error = await rejects(
      db.query("UPDATE public.user_custom_drawers SET visibility = 'public' WHERE id = $1", [drawers.antiga.id]),
    );
    expect(error.message).toMatch(/PREMIUM_REQUIRED/);
    const ok = await db.query("UPDATE public.user_custom_drawers SET visibility = 'private' WHERE id = $1", [drawers.antiga.id]);
    expect(ok.affectedRows).toBe(1);
    await db.query("UPDATE public.user_custom_drawers SET visibility = 'friends' WHERE id = $1", [drawers.antiga.id]);

    await actAs(db, OWNER);
    const pub = await db.query("UPDATE public.user_custom_drawers SET visibility = 'public' WHERE id = $1", [drawers.amigos.id]);
    expect(pub.affectedRows).toBe(1);
    await db.query("UPDATE public.user_custom_drawers SET visibility = 'friends' WHERE id = $1", [drawers.amigos.id]);
  });

  it("ex-assinante continua usando a gaveta antiga (renomear, adicionar itens)", async () => {
    await actAs(db, EXPIRED);
    const r = await db.query("UPDATE public.user_custom_drawers SET name = 'Renomeada' WHERE id = $1", [drawers.antiga.id]);
    expect(r.affectedRows).toBe(1);
    await db.query(
      `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
       VALUES ($1, $2, 'movie-77', 'movie', '{"title":"Novo"}')`,
      [EXPIRED, drawers.antiga.id],
    );
  });

  it("o link da gaveta não pode ser trocado pelo app", async () => {
    await actAs(db, OWNER);
    const error = await rejects(
      db.query("UPDATE public.user_custom_drawers SET public_slug = 'aaaaaaaaaaaa' WHERE id = $1", [drawers.pub.id]),
    );
    expect(error.message).toMatch(/link da gaveta/);
  });

  it("visibilidade inválida é recusada", async () => {
    await actAs(db, OWNER);
    const error = await rejects(
      db.query("UPDATE public.user_custom_drawers SET visibility = 'todos' WHERE id = $1", [drawers.pub.id]),
    );
    expect(error.message).toMatch(/visibility_check/);
  });
});

describe("Página da gaveta por link", () => {
  it("gaveta pública abre para qualquer pessoa, até sem login, sem notas nem comentários", async () => {
    const p = await page(null, drawers.pub.slug);
    expect(p).toMatchObject({ name: "Gaveta pub", is_owner: false, can_edit: false });
    expect(p!.items).toHaveLength(1);
    expect(p!.items[0]).toMatchObject({ title: "Filme pub", poster_url: "https://x/p.jpg" });
    expect(JSON.stringify(p)).not.toMatch(/comentário pessoal|rating|comment|email/);
  });

  it("gaveta de amigos só abre para amigos e para o dono", async () => {
    expect(await page(null, drawers.amigos.slug)).toBeNull();
    expect(await page(STRANGER, drawers.amigos.slug)).toBeNull();
    expect(await page(FRIEND, drawers.amigos.slug)).toMatchObject({ name: "Gaveta amigos" });
    expect(await page(OWNER, drawers.amigos.slug)).toMatchObject({ is_owner: true, can_edit: true });
  });

  it("gaveta 'Só eu' não abre nem para amigos", async () => {
    expect(await page(FRIEND, drawers.priv.slug)).toBeNull();
    expect(await page(OWNER, drawers.priv.slug)).toMatchObject({ is_owner: true });
  });

  it("link inválido ou inexistente devolve vazio", async () => {
    expect(await page(OWNER, "não-é-link")).toBeNull();
    expect(await page(OWNER, "000000000000")).toBeNull();
  });
});

describe("Convites para editar", () => {
  it("Gavetta+ convida um amigo grátis, que aceita e adiciona títulos", async () => {
    await actAs(db, OWNER);
    await db.query(
      "INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')",
      [drawers.priv.id, FRIEND, OWNER],
    );
    await actAs(db, FRIEND);
    await db.query("UPDATE public.shared_drawer_members SET status = 'accepted' WHERE drawer_id = $1 AND user_id = $2", [
      drawers.priv.id,
      FRIEND,
    ]);
    await db.query(
      `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
       VALUES ($1, $2, 'movie-555', 'movie', '{"title":"Do convidado"}')`,
      [OWNER, drawers.priv.id],
    );
    const p = await page(FRIEND, drawers.priv.slug);
    expect(p).toMatchObject({ is_member: true, can_edit: true });
    expect(p!.items.map((i) => i.title)).toContain("Do convidado");
  });

  it("com a gaveta trancada, o convidado vê mas não edita", async () => {
    await actAs(db, OWNER);
    await db.query("UPDATE public.user_custom_drawers SET shared_permission = 'locked' WHERE id = $1", [drawers.priv.id]);
    expect(await page(FRIEND, drawers.priv.slug)).toMatchObject({ is_member: true, can_edit: false });
    await actAs(db, FRIEND);
    await rejects(
      db.query(
        `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
         VALUES ($1, $2, 'movie-556', 'movie', '{}')`,
        [OWNER, drawers.priv.id],
      ),
    );
    await actAs(db, OWNER);
    await db.query("UPDATE public.user_custom_drawers SET shared_permission = 'open' WHERE id = $1", [drawers.priv.id]);
  });

  it("sem Gavetta+, não dá para convidar novos editores", async () => {
    await actAs(db, EXPIRED);
    const error = await rejects(
      db.query(
        "INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')",
        [drawers.antiga.id, FRIEND, EXPIRED],
      ),
    );
    expect(error.message).toMatch(/PREMIUM_REQUIRED/);
  });

  it("cada gaveta aceita até 10 convidados", async () => {
    await actAsBackend(db);
    const extra: string[] = [];
    for (let i = 0; i < 10; i++) {
      const id = `20000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`;
      await createUser(db, id, `extra_${i}`);
      extra.push(id);
    }
    await actAs(db, OWNER);
    // O amigo já é convidado: cabem mais 9.
    for (const id of extra.slice(0, 9)) {
      await db.query(
        "INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')",
        [drawers.priv.id, id, OWNER],
      );
    }
    const error = await rejects(
      db.query(
        "INSERT INTO public.shared_drawer_members (drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')",
        [drawers.priv.id, extra[9], OWNER],
      ),
    );
    expect(error.message).toMatch(/DRAWER_MEMBER_LIMIT/);
  });
});

describe("Coleções Gavetta", () => {
  it("usuário grátis vê as coleções publicadas, incluindo o MCU completo em ordem", async () => {
    await actAs(db, STRANGER);
    const list = await db.query<{ slug: string }>("SELECT slug FROM public.curated_drawers ORDER BY sort_order");
    expect(list.rows.map((r) => r.slug)).toContain("mcu");
    const items = await db.query<{ title: string; position: number }>(
      `SELECT i.title, i.position FROM public.curated_drawer_items i
       JOIN public.curated_drawers d ON d.id = i.drawer_id WHERE d.slug = 'mcu' ORDER BY i.position`,
    );
    expect(items.rows).toHaveLength(37);
    expect(items.rows[0].title).toBe("Homem de Ferro");
    expect(items.rows[36].title).toBe("Quarteto Fantástico: Primeiros Passos");
  });

  it("coleção não publicada aparece só para admin", async () => {
    await actAsBackend(db);
    await db.query("INSERT INTO public.curated_drawers (slug, name, is_published) VALUES ('rascunho', 'Rascunho', false)");
    await actAs(db, STRANGER);
    expect((await db.query("SELECT 1 FROM public.curated_drawers WHERE slug = 'rascunho'")).rows).toHaveLength(0);
    await actAs(db, ADMIN);
    expect((await db.query("SELECT 1 FROM public.curated_drawers WHERE slug = 'rascunho'")).rows).toHaveLength(1);
  });

  it("visitante sem login não lê as coleções pela API", async () => {
    await actAs(db, null);
    const r = await db.query("SELECT 1 FROM public.curated_drawers").catch(() => ({ rows: [] }));
    expect(r.rows).toHaveLength(0);
  });

  it("usuário grátis segue e deixa de seguir; não segue por outra pessoa nem rascunhos", async () => {
    await actAs(db, STRANGER);
    const mcu = await db.query<{ id: string }>("SELECT id FROM public.curated_drawers WHERE slug = 'mcu'");
    const mcuId = mcu.rows[0].id;
    await db.query("INSERT INTO public.curated_drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [STRANGER, mcuId]);
    expect((await db.query("SELECT 1 FROM public.curated_drawer_follows")).rows).toHaveLength(1);

    const forOther = await rejects(
      db.query("INSERT INTO public.curated_drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FRIEND, mcuId]),
    );
    expect(forOther.message).toMatch(/row-level security/);

    await actAsBackend(db);
    const draft = await db.query<{ id: string }>("SELECT id FROM public.curated_drawers WHERE slug = 'rascunho'");
    await actAs(db, STRANGER);
    await rejects(
      db.query("INSERT INTO public.curated_drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [STRANGER, draft.rows[0].id]),
    );

    await actAs(db, FRIEND);
    expect((await db.query("SELECT 1 FROM public.curated_drawer_follows")).rows).toHaveLength(0);

    await actAs(db, STRANGER);
    const del = await db.query("DELETE FROM public.curated_drawer_follows WHERE drawer_id = $1", [mcuId]);
    expect(del.affectedRows).toBe(1);
  });

  it("copiar a coleção inteira continua sendo Gavetta+", async () => {
    await actAs(db, STRANGER);
    const mcu = await db.query<{ id: string }>("SELECT id FROM public.curated_drawers WHERE slug = 'mcu'");
    const error = await rejects(db.query("SELECT public.copy_curated_drawer($1)", [mcu.rows[0].id]));
    expect(error.message).toMatch(/Recurso do Gavetta\+/);

    await actAs(db, OWNER);
    const copied = await db.query<{ id: string }>("SELECT public.copy_curated_drawer($1) AS id", [mcu.rows[0].id]);
    expect(copied.rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
