// @vitest-environment node
// Gavettas, Fase 2: curtir e seguir gavetas, Explorar, moderação e avisos de
// título novo para Gavetta+. Roda contra o schema real (todas as migrations).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const OWNER = "30000000-0000-4000-8000-000000000001"; // Gavetta+, dono das gavetas
const FAN = "30000000-0000-4000-8000-000000000002"; // Gavetta+, segue
const FREE = "30000000-0000-4000-8000-000000000003"; // grátis, sem relação
const FRIEND = "30000000-0000-4000-8000-000000000004"; // grátis, amigo do OWNER
const ADMIN = "30000000-0000-4000-8000-000000000005";
const BLOCKED = "30000000-0000-4000-8000-000000000006"; // conta bloqueada, Gavetta+

let db: PGlite;
const d: Record<string, { id: string; slug: string }> = {};
let itemSeq = 100;

async function rejects(promise: Promise<unknown>): Promise<{ message: string }> {
  try {
    await promise;
  } catch (error) {
    return error as { message: string };
  }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function addItem(owner: string, drawerKey: string, title: string) {
  itemSeq += 1;
  await db.query(
    `INSERT INTO public.user_drawer_assignments (user_id, drawer_id, production_id, production_type, production_data)
     VALUES ($1, $2, $3, 'movie', $4)`,
    [owner, d[drawerKey].id, `movie-${itemSeq}`, JSON.stringify({ title, posterUrl: `https://img/${itemSeq}.jpg` })],
  );
}

async function createDrawer(key: string, owner: string, visibility: string, items: number) {
  await actAsBackend(db);
  const r = await db.query<{ id: string; public_slug: string }>(
    "INSERT INTO public.user_custom_drawers (user_id, name, visibility) VALUES ($1, $2, $3) RETURNING id, public_slug",
    [owner, `Gaveta ${key}`, visibility],
  );
  d[key] = { id: r.rows[0].id, slug: r.rows[0].public_slug };
  for (let i = 0; i < items; i++) await addItem(owner, key, `${key} ${i}`);
}

type Explore = Array<{ slug: string; like_count: number; follow_count: number; liked: boolean; following: boolean; posters: string[] }>;

async function explore(viewer: string, sort = "popular"): Promise<Explore> {
  await actAs(db, viewer);
  const r = await db.query<{ e: Explore }>("SELECT public.explore_public_drawers($1, 24) AS e", [sort]);
  return r.rows[0].e;
}

async function notificationsOf(user: string) {
  await actAsBackend(db);
  const r = await db.query<{ title: string; message: string; related_content_id: string; context: Record<string, string> }>(
    "SELECT title, message, related_content_id, context FROM public.notifications WHERE user_id = $1 AND type = 'drawer_new_title' ORDER BY created_at",
    [user],
  );
  return r.rows;
}

beforeAll(async () => {
  db = await createSupabaseTestDb();
  for (const [id, handle] of [
    [OWNER, "dono_social"],
    [FAN, "fa_social"],
    [FREE, "gratis_social"],
    [FRIEND, "amigo_social"],
    [ADMIN, "admin_social"],
    [BLOCKED, "bloqueado_social"],
  ]) {
    await createUser(db, id, handle);
  }
  await actAsBackend(db);
  await db.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')", [ADMIN]);
  for (const u of [OWNER, FAN, BLOCKED]) {
    await db.query("INSERT INTO public.premium_grants (user_id, granted_by, reason) VALUES ($1, $2, 'teste')", [u, ADMIN]);
  }
  await db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [OWNER, FRIEND]);
  await db.query("INSERT INTO public.account_blocks (user_id, blocked_by, reason) VALUES ($1, $2, 'teste')", [BLOCKED, ADMIN]);

  await createDrawer("pop", OWNER, "public", 3);
  await createDrawer("nova", OWNER, "public", 4);
  await createDrawer("curta", OWNER, "public", 2); // menos de 3 títulos: fora do Explorar
  await createDrawer("amigos", OWNER, "friends", 3);
  await createDrawer("priv", OWNER, "private", 3);
  await createDrawer("bloq", BLOCKED, "public", 5);
}, 180_000);

afterAll(async () => {
  await db?.close();
});

describe("Curtir e seguir gavetas", () => {
  it("qualquer usuário curte e segue uma gaveta pública", async () => {
    await actAs(db, FREE);
    await db.query("INSERT INTO public.drawer_likes (user_id, drawer_id) VALUES ($1, $2)", [FREE, d.pop.id]);
    await db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FREE, d.pop.id]);
    const r = await db.query<{ p: { like_count: number; follow_count: number; liked: boolean; following: boolean } }>(
      "SELECT public.get_drawer_page($1) AS p",
      [d.pop.slug],
    );
    expect(r.rows[0].p).toMatchObject({ like_count: 1, follow_count: 1, liked: true, following: true });
  });

  it("não dá para curtir nem seguir a própria gaveta, nem em nome de outra pessoa", async () => {
    await actAs(db, OWNER);
    await rejects(db.query("INSERT INTO public.drawer_likes (user_id, drawer_id) VALUES ($1, $2)", [OWNER, d.pop.id]));
    await rejects(db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [OWNER, d.pop.id]));
    await actAs(db, FREE);
    await rejects(db.query("INSERT INTO public.drawer_likes (user_id, drawer_id) VALUES ($1, $2)", [FAN, d.nova.id]));
  });

  it("gaveta de amigos: só amigos seguem; 'Só eu': ninguém de fora", async () => {
    await actAs(db, FREE);
    await rejects(db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FREE, d.amigos.id]));
    await actAs(db, FRIEND);
    await db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FRIEND, d.amigos.id]);
    await rejects(db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FRIEND, d.priv.id]));
  });

  it("cada usuário só vê as próprias curtidas e seguidas", async () => {
    await actAs(db, FAN);
    expect((await db.query("SELECT 1 FROM public.drawer_likes")).rows).toHaveLength(0);
    expect((await db.query("SELECT 1 FROM public.drawer_follows")).rows).toHaveLength(0);
  });

  it("'Seguindo' lista as gavetas seguidas e some quando a gaveta fica privada", async () => {
    await actAs(db, FRIEND);
    let r = await db.query<{ f: Array<{ slug: string; items: unknown[] }> }>("SELECT public.my_followed_drawers() AS f");
    expect(r.rows[0].f.map((x) => x.slug)).toEqual([d.amigos.slug]);
    expect(r.rows[0].f[0].items).toHaveLength(3);

    await actAs(db, OWNER);
    await db.query("UPDATE public.user_custom_drawers SET visibility = 'private' WHERE id = $1", [d.amigos.id]);
    await actAs(db, FRIEND);
    r = await db.query("SELECT public.my_followed_drawers() AS f");
    expect(r.rows[0].f).toEqual([]);

    await actAs(db, OWNER);
    await db.query("UPDATE public.user_custom_drawers SET visibility = 'friends' WHERE id = $1", [d.amigos.id]);
  });
});

describe("Explorar", () => {
  it("lista só gavetas públicas com 3+ títulos de contas não bloqueadas, por popularidade", async () => {
    const list = await explore(FAN);
    expect(list.map((x) => x.slug)).toEqual([d.pop.slug, d.nova.slug]);
    expect(list[0]).toMatchObject({ like_count: 1, follow_count: 1, liked: false, following: false });
    expect(list[0].posters).toHaveLength(3);
  });

  it("ordena por novidade quando pedido", async () => {
    await actAsBackend(db);
    await addItem(OWNER, "nova", "mais recente");
    const list = await explore(FAN, "recent");
    expect(list[0].slug).toBe(d.nova.slug);
  });

  it("visitante sem login não chama o Explorar", async () => {
    await actAs(db, null);
    const error = await rejects(db.query("SELECT public.explore_public_drawers('popular', 10)"));
    expect(error.message).toMatch(/permission denied/);
  });
});

describe("Moderação do Explorar", () => {
  it("o dono não muda a moderação da própria gaveta", async () => {
    await actAs(db, OWNER);
    const error = await rejects(
      db.query("UPDATE public.user_custom_drawers SET hidden_from_explore = true WHERE id = $1", [d.pop.id]),
    );
    expect(error.message).toMatch(/moderação/);
  });

  it("só admin oculta; a gaveta some do Explorar, mas o link continua funcionando", async () => {
    await actAs(db, FREE);
    expect((await rejects(db.query("SELECT public.admin_set_drawer_hidden($1, true)", [d.pop.id]))).message).toMatch(/Not authorized/);

    await actAs(db, ADMIN);
    await db.query("SELECT public.admin_set_drawer_hidden($1, true)", [d.pop.id]);
    expect((await explore(FAN)).map((x) => x.slug)).not.toContain(d.pop.slug);

    await actAs(db, FREE);
    const page = await db.query<{ p: { name: string; hidden_from_explore: boolean | null } }>("SELECT public.get_drawer_page($1) AS p", [d.pop.slug]);
    expect(page.rows[0].p).toMatchObject({ name: "Gaveta pop", hidden_from_explore: null });
    await actAs(db, OWNER);
    const own = await db.query<{ p: { hidden_from_explore: boolean } }>("SELECT public.get_drawer_page($1) AS p", [d.pop.slug]);
    expect(own.rows[0].p.hidden_from_explore).toBe(true);

    await actAs(db, ADMIN);
    await db.query("SELECT public.admin_set_drawer_hidden($1, false)", [d.pop.id]);
  });
});

describe("Avisos de título novo (Gavetta+)", () => {
  it("quem é Gavetta+ e segue a gaveta recebe aviso; grátis e dono, não", async () => {
    await actAs(db, FAN);
    await db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FAN, d.nova.id]);
    await actAs(db, FREE);
    await db.query("INSERT INTO public.drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FREE, d.nova.id]);

    await actAs(db, OWNER);
    await addItem(OWNER, "nova", "Duna");

    const fan = await notificationsOf(FAN);
    expect(fan).toHaveLength(1);
    expect(fan[0]).toMatchObject({ title: "Novidade em Gaveta nova", message: "Duna entrou na gavetta." });
    expect(fan[0].context).toMatchObject({ kind: "drawer", slug: d.nova.slug });
    expect(await notificationsOf(FREE)).toHaveLength(0);
    expect(await notificationsOf(OWNER)).toHaveLength(0);
  });

  it("no máximo um aviso por gaveta a cada 6 horas", async () => {
    await actAs(db, OWNER);
    await addItem(OWNER, "nova", "Duna 2");
    await addItem(OWNER, "nova", "Duna 3");
    expect(await notificationsOf(FAN)).toHaveLength(1);
  });

  it("título novo numa Coleção Gavetta avisa os seguidores Gavetta+", async () => {
    await actAsBackend(db);
    const mcu = await db.query<{ id: string }>("SELECT id FROM public.curated_drawers WHERE slug = 'mcu'");
    await actAs(db, FAN);
    await db.query("INSERT INTO public.curated_drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FAN, mcu.rows[0].id]);
    await actAs(db, FREE);
    await db.query("INSERT INTO public.curated_drawer_follows (user_id, drawer_id) VALUES ($1, $2)", [FREE, mcu.rows[0].id]);

    await actAsBackend(db);
    await db.query(
      "INSERT INTO public.curated_drawer_items (drawer_id, media_type, tmdb_id, title, position) VALUES ($1, 'movie', 999001, 'Vingadores: Doomsday', 38)",
      [mcu.rows[0].id],
    );
    const fan = await notificationsOf(FAN);
    expect(fan.at(-1)).toMatchObject({
      title: "Novidade em Universo Cinematográfico Marvel",
      message: "Vingadores: Doomsday entrou na coleção.",
      related_content_id: "movie-999001",
    });
    expect(await notificationsOf(FREE)).toHaveLength(0);
  });

  it("quem desliga a preferência não recebe", async () => {
    await actAsBackend(db);
    await db.query(
      "INSERT INTO public.notification_preferences (user_id, followed_updates) VALUES ($1, false) ON CONFLICT (user_id) DO UPDATE SET followed_updates = false",
      [FAN],
    );
    const before = (await notificationsOf(FAN)).length;
    const mcu = await db.query<{ id: string }>("SELECT id FROM public.curated_drawers WHERE slug = 'mcu'");
    await db.query(
      "INSERT INTO public.curated_drawer_items (drawer_id, media_type, tmdb_id, title, position) VALUES ($1, 'movie', 999002, 'Vingadores: Guerras Secretas', 39)",
      [mcu.rows[0].id],
    );
    expect(await notificationsOf(FAN)).toHaveLength(before);
  });
});
