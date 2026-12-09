// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';

const uid = '10000000-0000-0000-0000-000000000001';
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE TABLE subscriptions(user_id uuid,status text,current_period_end timestamptz);
    CREATE TABLE premium_grants(user_id uuid,expires_at timestamptz);
    CREATE TABLE user_drawer_assignments(id uuid,user_id uuid,production_id text,production_type text,production_data jsonb,rating int,rewatch_count int,created_at timestamptz,drawer_id text);
    CREATE TABLE watched_episodes(user_id uuid,tmdb_tv_id int,season_number int,episode_number int,watched_at timestamptz);
    CREATE TABLE episode_ratings(user_id uuid,tmdb_tv_id int,season_number int,episode_number int,rating int);`);
  const billing = readFileSync('drizzle/migrations/0013_gavetta_plus_billing_schema.sql','utf8');
  const start = billing.indexOf('CREATE OR REPLACE FUNCTION public.is_premium');
  await db.exec(billing.slice(start,billing.indexOf('$$;',start)+3));
  const stats = readFileSync('drizzle/migrations/0018_create_get_user_stats_rpc.sql','utf8');
  await db.exec(stats.slice(0,stats.indexOf('$function$;',stats.indexOf('AS $function$'))+12));
}, 30000);
beforeEach(async () => {
  await db.exec('DELETE FROM subscriptions; DELETE FROM premium_grants;');
  await db.query("SELECT set_config('test.uid',$1,false)",[uid]);
});
afterAll(async () => { await db?.close(); });
async function premium(status: string, end: string) {
  await db.query(`INSERT INTO subscriptions VALUES ($1,$2,now()+$3::interval)`,[uid,status,end]);
  return (await db.query<{allowed:boolean}>('SELECT is_premium($1) AS allowed',[uid])).rows[0].allowed;
}
describe('is_premium: função SQL real', () => {
  it('active libera acesso',async()=>expect(await premium('active','1 day')).toBe(true));
  it('pending não libera acesso',async()=>expect(await premium('pending','1 day')).toBe(false));
  it('expired não libera acesso',async()=>expect(await premium('expired','1 day')).toBe(false));
  it('refunded não libera acesso',async()=>expect(await premium('refunded','1 day')).toBe(false));
  it('past_due libera dentro dos 3 dias',async()=>expect(await premium('past_due','-2 days -23 hours')).toBe(true));
  it('past_due nega após 3 dias',async()=>expect(await premium('past_due','-3 days -1 second')).toBe(false));
  it('past_due nega no limite exato de 3 dias',async()=>{
    await db.exec('BEGIN');
    try { expect(await premium('past_due','-3 days')).toBe(false); } finally { await db.exec('ROLLBACK'); }
  });
  it('canceled mantém o período pago',async()=>expect(await premium('canceled','1 day')).toBe(true));
  it('canceled perde acesso ao fim do período',async()=>expect(await premium('canceled','-1 second')).toBe(false));
  it('cortesia sem fim libera acesso',async()=>{await db.query('INSERT INTO premium_grants VALUES ($1,NULL)',[uid]);expect((await db.query<{ok:boolean}>('SELECT is_premium($1) ok',[uid])).rows[0].ok).toBe(true);});
  it('cortesia vencida não libera acesso',async()=>{await db.query("INSERT INTO premium_grants VALUES ($1,now()-interval '1 second')",[uid]);expect((await db.query<{ok:boolean}>('SELECT is_premium($1) ok',[uid])).rows[0].ok).toBe(false);});
  it('sem assinatura ou cortesia é grátis',async()=>expect((await db.query<{ok:boolean}>('SELECT is_premium($1) ok',[uid])).rows[0].ok).toBe(false));
});
describe('RPC premium: SQL real',()=>{
  it('grátis não acessa todos os tempos',async()=>{await expect(db.query('SELECT get_user_stats(NULL)')).rejects.toThrow('PREMIUM_REQUIRED');});
  it('grátis não acessa outros anos',async()=>{await expect(db.query('SELECT get_user_stats(extract(year from now())::int-1)')).rejects.toThrow('PREMIUM_REQUIRED');});
  it('grátis recebe apenas resumo atual sem gráficos ou rankings',async()=>{const {rows}=await db.query<{result:Record<string,unknown>}>('SELECT get_user_stats(extract(year from now() at time zone \'America/Sao_Paulo\')::int) AS result');expect(rows[0].result.is_premium).toBe(false);expect(rows[0].result.summary).toMatchObject({titles_watched:0,episodes_watched:0,total_hours:0});expect(Object.keys(rows[0].result).sort()).toEqual(['available_years','is_premium','summary','year']);});
  it('sem sessão a RPC recusa acesso',async()=>{await db.query("SELECT set_config('test.uid','',false)");await expect(db.query('SELECT get_user_stats(NULL)')).rejects.toThrow('Not authenticated');});
  it('premium recebe gráficos completos',async()=>{await premium('active','1 day');const {rows}=await db.query<{result:Record<string,unknown>}>('SELECT get_user_stats(NULL) AS result');expect(rows[0].result.is_premium).toBe(true);expect(rows[0].result).toHaveProperty('rating_distribution');});
});