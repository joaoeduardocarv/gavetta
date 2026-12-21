// @vitest-environment node
// Gavettas, Fase 3: o Meu Oscar como evento. Roda contra o schema real
// (todas as migrations): publicação, trava, bolão dos amigos, pontos e avisos.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { actAs, actAsBackend, createSupabaseTestDb, createUser } from "./supabaseDb";

const ADMIN = "40000000-0000-4000-8000-000000000001";
const ANA = "40000000-0000-4000-8000-000000000002";
const BIA = "40000000-0000-4000-8000-000000000003"; // amiga da Ana
const CAIO = "40000000-0000-4000-8000-000000000004"; // não é amigo de ninguém
const BLOQ = "40000000-0000-4000-8000-000000000005"; // amigo da Ana, conta bloqueada
const DUDA = "40000000-0000-4000-8000-000000000006"; // amiga da Ana, desligou os avisos de eventos

let db: PGlite;
let edition = "";
const cat: Record<string, string> = {}; // "filme", "direcao", "som"
const nom: Record<string, string> = {};

async function rejects(promise: Promise<unknown>): Promise<{ message: string }> {
  try {
    await promise;
  } catch (error) {
    return error as { message: string };
  }
  throw new Error("Era esperado que a operação fosse recusada");
}

async function ballotOf(user: string): Promise<string> {
  await actAs(db, user);
  const r = await db.query<{ id: string }>(
    "INSERT INTO public.oscar_ballots (edition_id, user_id) VALUES ($1, $2) RETURNING id",
    [edition, user],
  );
  return r.rows[0].id;
}

async function pick(ballot: string, category: string, value: { tmdb_id: number; title: string; kind?: string; nominee?: string }) {
  await db.query(
    `INSERT INTO public.oscar_picks (ballot_id, category_id, will_win_nominee_id, free_pick)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (ballot_id, category_id) DO UPDATE SET will_win_nominee_id = EXCLUDED.will_win_nominee_id, free_pick = EXCLUDED.free_pick`,
    [ballot, category, value.nominee ?? null, JSON.stringify({ kind: value.kind ?? "film", tmdb_id: value.tmdb_id, title: value.title, image: null })],
  );
}

async function setEdition(patch: string, params: unknown[] = []) {
  await actAs(db, ADMIN);
  await db.query(`UPDATE public.oscar_editions SET ${patch} WHERE id = $1`, [edition, ...params]);
}

type Board = {
  revealed: boolean;
  participants: Array<{ username: string; is_me: boolean; picks_count: number; points: number | null; major_points: number | null; picks: Array<{ category: string; title: string; hit: boolean }> | null }>;
};

async function board(user: string): Promise<Board | null> {
  await actAs(db, user);
  const r = await db.query<{ b: Board | null }>("SELECT public.oscar_friends_board($1) AS b", [edition]);
  return r.rows[0].b;
}

async function eventNotices(user: string) {
  await actAsBackend(db);
  const r = await db.query<{ title: string; message: string; context: Record<string, string> }>(
    "SELECT title, message, context FROM public.notifications WHERE user_id = $1 AND type = 'event_update' ORDER BY created_at",
    [user],
  );
  return r.rows;
}

const ballots: Record<string, string> = {};

beforeAll(async () => {
  db = await createSupabaseTestDb();
  for (const [id, handle] of [[ADMIN, "admin_oscar"], [ANA, "ana"], [BIA, "bia"], [CAIO, "caio"], [BLOQ, "bloq"], [DUDA, "duda"]]) {
    await createUser(db, id, handle);
  }
  await actAsBackend(db);
  await db.query("INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin')", [ADMIN]);
  for (const friend of [BIA, BLOQ, DUDA]) {
    await db.query("INSERT INTO public.friendships (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [ANA, friend]);
  }
  await db.query("INSERT INTO public.account_blocks (user_id, blocked_by, reason) VALUES ($1, $2, 'teste')", [BLOQ, ADMIN]);
  await db.query("INSERT INTO public.notification_preferences (user_id, event_updates) VALUES ($1, false)", [DUDA]);

  const e = await db.query<{ id: string; status: string; locks_at: string | null }>("SELECT id, status, locks_at FROM public.oscar_editions WHERE year = 2027");
  edition = e.rows[0].id;
  expect(e.rows[0].status).toBe("draft");
  expect(e.rows[0].locks_at).not.toBeNull();
  // Trava num futuro distante para os testes controlarem o momento.
  await db.query("UPDATE public.oscar_editions SET locks_at = now() + interval '30 days' WHERE id = $1", [edition]);

  const c = await db.query<{ id: string; name: string }>(
    "SELECT id, name FROM public.oscar_categories WHERE edition_id = $1 AND name IN ('Melhor Filme', 'Melhor Direção', 'Melhor Som')",
    [edition],
  );
  for (const row of c.rows) {
    cat[row.name === "Melhor Filme" ? "filme" : row.name === "Melhor Direção" ? "direcao" : "som"] = row.id;
  }
  const insertNominee = async (key: string, category: string, tmdb: number, title: string) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO public.oscar_nominees (category_id, tmdb_id, title) VALUES ($1, $2, $3) RETURNING id",
      [category, tmdb, title],
    );
    nom[key] = r.rows[0].id;
  };
  await insertNominee("odisseia", cat.filme, 1368337, "A Odisseia");
  await insertNominee("bola", cat.filme, 1422041, "A Bola Preta");
  await insertNominee("nolan", cat.direcao, 525, "Christopher Nolan");
  await insertNominee("outro", cat.direcao, 95606, "Outro diretor");
  await insertNominee("som", cat.som, 1368337, "A Odisseia");
}, 180_000);

afterAll(async () => {
  await db?.close();
});

describe("Publicação do evento", () => {
  it("em rascunho, só admin vê e monta cédula", async () => {
    await actAs(db, ANA);
    expect((await db.query("SELECT 1 FROM public.oscar_editions")).rows).toHaveLength(0);
    expect((await db.query("SELECT 1 FROM public.oscar_categories")).rows).toHaveLength(0);
    await rejects(db.query("INSERT INTO public.oscar_ballots (edition_id, user_id) VALUES ($1, $2)", [edition, ANA]));
    expect(await board(ANA)).toBeNull();

    const adminBallot = await ballotOf(ADMIN);
    await pick(adminBallot, cat.filme, { tmdb_id: 1422041, title: "A Bola Preta", nominee: nom.bola });
  });

  it("ao abrir, todos são avisados, menos contas bloqueadas e quem desligou os avisos", async () => {
    await setEdition("status = 'open'");
    for (const user of [ANA, BIA, CAIO]) {
      const notices = await eventNotices(user);
      expect(notices).toHaveLength(1);
      expect(notices[0]).toMatchObject({ title: "Meu Oscar 2027 está aberto" });
      expect(notices[0].context).toMatchObject({ kind: "event", path: "/meu-oscar-2027" });
    }
    expect(await eventNotices(BLOQ)).toHaveLength(0);
    expect(await eventNotices(DUDA)).toHaveLength(0);
  });

  it("cada um monta só a própria cédula", async () => {
    ballots.ana = await ballotOf(ANA);
    await pick(ballots.ana, cat.filme, { tmdb_id: 1368337, title: "A Odisseia", nominee: nom.odisseia });
    await pick(ballots.ana, cat.direcao, { tmdb_id: 525, title: "Christopher Nolan", kind: "person" });

    ballots.bia = await ballotOf(BIA);
    await pick(ballots.bia, cat.filme, { tmdb_id: 1422041, title: "A Bola Preta" });
    await pick(ballots.bia, cat.som, { tmdb_id: 1368337, title: "A Odisseia" });

    await actAs(db, CAIO);
    await rejects(db.query("INSERT INTO public.oscar_ballots (edition_id, user_id) VALUES ($1, $2)", [edition, ANA]));
    await rejects(pick(ballots.ana, cat.som, { tmdb_id: 1, title: "Intruso" }));
    expect((await db.query("SELECT 1 FROM public.oscar_picks WHERE ballot_id = $1", [ballots.ana])).rows).toHaveLength(0);
    await db.query("UPDATE public.oscar_picks SET free_pick = '{}' WHERE ballot_id = $1", [ballots.ana]);

    ballots.caio = await ballotOf(CAIO);
    await pick(ballots.caio, cat.filme, { tmdb_id: 1368337, title: "A Odisseia" });
    ballots.bloq = await ballotOf(BLOQ);
    await pick(ballots.bloq, cat.filme, { tmdb_id: 1368337, title: "A Odisseia" });

    await actAs(db, ANA);
    const own = await db.query<{ title: string }>("SELECT free_pick->>'title' AS title FROM public.oscar_picks WHERE ballot_id = $1 ORDER BY 1", [ballots.ana]);
    expect(own.rows.map((r) => r.title)).toEqual(["A Odisseia", "Christopher Nolan"]);
  });

  it("antes da trava o bolão mostra só quem participa, sem palpites nem pontos", async () => {
    const b = await board(ANA);
    expect(b?.revealed).toBe(false);
    expect(b?.participants.map((p) => p.username).sort()).toEqual(["ana", "bia"]);
    for (const p of b?.participants ?? []) {
      expect(p.points).toBeNull();
      expect(p.picks).toBeNull();
    }
    expect(b?.participants.find((p) => p.username === "ana")).toMatchObject({ is_me: true, picks_count: 2 });
  });

  it("indicados oficiais avisam só quem já tem cédula", async () => {
    await setEdition("mode = 'official'");
    expect((await eventNotices(ANA)).map((n) => n.title)).toContain("Saíram os indicados oficiais");
    await createUser(db, "40000000-0000-4000-8000-000000000007", "sem_cedula");
    expect((await eventNotices("40000000-0000-4000-8000-000000000007")).map((n) => n.title)).not.toContain("Saíram os indicados oficiais");
  });
});

describe("Trava e resultado", () => {
  it("na hora da cerimônia as cédulas travam sozinhas", async () => {
    await setEdition("locks_at = now() - interval '1 minute'");
    await actAs(db, ANA);
    await rejects(pick(ballots.ana, cat.som, { tmdb_id: 1368337, title: "A Odisseia" }));
    expect((await db.query("UPDATE public.oscar_picks SET free_pick = '{}' WHERE ballot_id = $1 RETURNING 1", [ballots.ana])).rows).toHaveLength(0);
    await actAs(db, "40000000-0000-4000-8000-000000000007");
    await rejects(db.query("INSERT INTO public.oscar_ballots (edition_id, user_id) VALUES ($1, $2)", [edition, "40000000-0000-4000-8000-000000000007"]));
  });

  it("depois da trava o bolão revela os palpites", async () => {
    const b = await board(BIA);
    expect(b?.revealed).toBe(true);
    const ana = b?.participants.find((p) => p.username === "ana");
    expect(ana?.picks?.map((p) => p.title)).toEqual(["A Odisseia", "Christopher Nolan"]);
    expect(b?.participants.map((p) => p.username)).not.toContain("caio");
  });

  it("pontua 1 por acerto e desempata pelas categorias principais", async () => {
    await actAs(db, ADMIN);
    await db.query("UPDATE public.oscar_nominees SET is_winner = true WHERE id = ANY($1)", [[nom.odisseia, nom.nolan, nom.som]]);
    const b = await board(ANA);
    // Ana: Filme (por indicado) + Direção (por id da pessoa) = 2, ambas principais.
    // Bia: Som (pelo id do filme) = 1, não principal.
    expect(b?.participants.map((p) => [p.username, p.points, p.major_points])).toEqual([
      ["ana", 2, 2],
      ["bia", 1, 0],
    ]);
    expect(b?.participants[1].picks?.find((p) => p.category === "Melhor Filme")?.hit).toBe(false);
    expect(b?.participants[1].picks?.find((p) => p.category === "Melhor Som")?.hit).toBe(true);
  });

  it("o resultado avisa cada participante com a própria pontuação", async () => {
    await setEdition("status = 'finished'");
    expect((await eventNotices(ANA)).at(-1)).toMatchObject({
      title: "Resultado do bolão do Meu Oscar 2027",
      message: "Você fez 2 pontos. Veja o ranking dos seus amigos.",
    });
    expect((await eventNotices(BIA)).at(-1)?.message).toBe("Você fez 1 ponto. Veja o ranking dos seus amigos.");
    expect(await eventNotices(BLOQ)).toHaveLength(0);
  });

  it("ninguém além do admin marca vencedores nem muda o evento", async () => {
    await actAs(db, ANA);
    expect((await db.query("UPDATE public.oscar_nominees SET is_winner = true WHERE id = $1 RETURNING 1", [nom.bola])).rows).toHaveLength(0);
    expect((await db.query("UPDATE public.oscar_editions SET status = 'open' WHERE id = $1 RETURNING 1", [edition])).rows).toHaveLength(0);
    await rejects(db.query("SELECT public.oscar_ballot_score($1)", [ballots.ana]));
  });

  it("a regra de tipos de notificação ganha event_update sem perder nenhum tipo existente", async () => {
    await actAsBackend(db);
    const r = await db.query<{ def: string }>("SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'notifications_type_check'");
    for (const type of ["activity", "activity_comment", "activity_like", "admin_notice", "drawer_new_title", "friend_accepted", "friend_request",
      "new_episodes", "new_season", "purchase_arrival", "recommendation", "rental_arrival", "shared_drawer_invite", "streaming_change", "upcoming_content", "event_update"]) {
      expect(r.rows[0].def).toContain(type);
    }
  });
});

