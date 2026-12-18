// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Executa a migration real 0033 e confere que o cliente não consegue criar
// amizades ou participações em gaveta já aceitas (auditoria S1/S3).
const attacker = '20000000-0000-0000-0000-00000000000b';
const victim = '20000000-0000-0000-0000-00000000000a';
const drawer = '30000000-0000-0000-0000-000000000001';
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE friendships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), requester_id uuid NOT NULL, addressee_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending');
    CREATE TABLE user_custom_drawers(id uuid PRIMARY KEY, user_id uuid NOT NULL);
    CREATE TABLE shared_drawer_members(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), drawer_id uuid NOT NULL, user_id uuid NOT NULL, invited_by uuid NOT NULL, status text NOT NULL DEFAULT 'pending');
    CREATE TABLE recommendations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sender_id uuid, receiver_id uuid);
    ALTER TABLE friendships ENABLE ROW LEVEL SECURITY;
    ALTER TABLE shared_drawer_members ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Users can create friend requests" ON friendships FOR INSERT WITH CHECK (auth.uid() = requester_id);
    CREATE POLICY "Users can view their own friendships" ON friendships FOR SELECT USING (auth.uid() IN (requester_id, addressee_id));
    CREATE POLICY "Users can create shared drawer invites" ON shared_drawer_members FOR INSERT WITH CHECK (
      auth.uid() = invited_by AND EXISTS (SELECT 1 FROM user_custom_drawers d WHERE d.id = drawer_id AND d.user_id = auth.uid()));
    CREATE POLICY "Users can view their shared drawer memberships" ON shared_drawer_members FOR SELECT USING (auth.uid() IN (user_id, invited_by));
    GRANT SELECT, INSERT ON friendships, shared_drawer_members TO authenticated;
    GRANT SELECT ON user_custom_drawers TO authenticated;
    GRANT SELECT, INSERT ON friendships TO service_role;`);
  await db.query('INSERT INTO user_custom_drawers VALUES ($1, $2)', [drawer, attacker]);
  const migration = readFileSync('drizzle/migrations/0033_lock_social_insert_status.sql', 'utf8');
  await db.exec(migration);
  // Precisa ser idempotente.
  await db.exec(migration);
}, 30000);

beforeEach(async () => {
  await db.exec('RESET ROLE; DELETE FROM friendships; DELETE FROM shared_drawer_members;');
  await db.query("SELECT set_config('test.uid', $1, false)", [attacker]);
});

afterAll(async () => {
  await db?.close();
});

const asClient = () => db.exec('SET ROLE authenticated');

describe('pedidos de amizade (S1)', () => {
  it('bloqueia o cliente de criar amizade já aceita', async () => {
    await asClient();
    await expect(
      db.query("INSERT INTO friendships(requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [attacker, victim]),
    ).rejects.toThrow(/pendentes/);
  });

  it('permite o pedido pendente normal', async () => {
    await asClient();
    await db.query('INSERT INTO friendships(requester_id, addressee_id) VALUES ($1, $2)', [attacker, victim]);
    const { rows } = await db.query<{ status: string }>('SELECT status FROM friendships');
    expect(rows).toEqual([{ status: 'pending' }]);
  });

  it('não afeta o backend (service role)', async () => {
    await db.exec('SET ROLE service_role');
    await db.query("INSERT INTO friendships(requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [attacker, victim]);
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM friendships');
    expect(rows[0].n).toBe(1);
  });
});

describe('convites de gaveta compartilhada (S3)', () => {
  it('bloqueia o dono de inserir o convidado já como aceito', async () => {
    await asClient();
    await expect(
      db.query(
        "INSERT INTO shared_drawer_members(drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'accepted')",
        [drawer, victim, attacker],
      ),
    ).rejects.toThrow(/pendentes/);
  });

  it('permite o convite pendente normal', async () => {
    await asClient();
    await db.query(
      "INSERT INTO shared_drawer_members(drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'pending')",
      [drawer, victim, attacker],
    );
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM shared_drawer_members');
    expect(rows[0].n).toBe(1);
  });

  it('rejeita status desconhecido mesmo vindo do backend', async () => {
    await expect(
      db.query(
        "INSERT INTO shared_drawer_members(drawer_id, user_id, invited_by, status) VALUES ($1, $2, $3, 'hacked')",
        [drawer, victim, attacker],
      ),
    ).rejects.toThrow(/shared_drawer_members_status_check/);
  });
});
