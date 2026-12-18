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
    CREATE TABLE import_usage(user_id uuid,kind text,source_url text,created_at timestamptz DEFAULT now());
    CREATE TABLE billing_events(id uuid);
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE user_drawer_assignments(id uuid,user_id uuid,production_id text,production_type text,production_data jsonb,rating int,rewatch_count int,created_at timestamptz,drawer_id text);
    CREATE TABLE watched_episodes(user_id uuid,tmdb_tv_id int,season_number int,episode_number int,watched_at timestamptz);
    CREATE TABLE episode_ratings(user_id uuid,tmdb_tv_id int,season_number int,episode_number int,rating int);`);
  await db.exec(`CREATE TABLE user_custom_drawers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,name text);
    GRANT SELECT,INSERT ON user_custom_drawers TO authenticated;
    ALTER TABLE user_custom_drawers ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Users can view their own drawers" ON user_custom_drawers FOR SELECT TO authenticated USING (auth.uid()=user_id);
    CREATE POLICY "Users can create their own drawers" ON user_custom_drawers FOR INSERT TO authenticated WITH CHECK (auth.uid()=user_id);`);
  const billing = readFileSync('drizzle/migrations/0013_gavetta_plus_billing_schema.sql','utf8');
  const start = billing.indexOf('CREATE OR REPLACE FUNCTION public.is_premium');
  await db.exec(billing.slice(start,billing.indexOf('$$;',start)+3));
  await db.exec(readFileSync('drizzle/migrations/0032_premium_custom_drawer_creation.sql','utf8'));
  const stats = readFileSync('drizzle/migrations/0018_create_get_user_stats_rpc.sql','utf8');
  await db.exec(stats.slice(0,stats.indexOf('$function$;',stats.indexOf('AS $function$'))+12));
  await db.exec(readFileSync('drizzle/migrations/0027_atomic_import_quota_reservation.sql','utf8'));
  await db.exec('GRANT ALL ON subscriptions,billing_events,premium_grants TO anon,authenticated;');
  await db.exec(readFileSync('drizzle/migrations/0026_billing_client_write_lockdown.sql','utf8'));
}, 30000);
beforeEach(async () => {
  await db.exec('RESET ROLE; DELETE FROM subscriptions; DELETE FROM premium_grants; DELETE FROM import_usage; DELETE FROM user_custom_drawers;');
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
describe('reserva de importação e permissões reais',()=>{
  it('cinco importações são aceitas e a sexta é bloqueada sem registro',async()=>{
    const results=await Promise.all(Array.from({length:6},()=>db.query<{result:{allowed:boolean,code?:string,used:number}}>("SELECT reserve_import_usage($1,'text',NULL,true) AS result",[uid])));
    expect(results.filter(r=>r.rows[0].result.allowed)).toHaveLength(5);
    expect(results[5].rows[0].result).toMatchObject({allowed:false,code:'IMPORT_QUOTA',used:5});
    expect((await db.query<{n:number}>('SELECT count(*)::int n FROM import_usage')).rows[0].n).toBe(5);
  });
  it('premium importa acima de cinco usos',async()=>{await premium('active','1 day');for(let i=0;i<6;i++)await db.query("SELECT reserve_import_usage($1,'text',NULL,true)",[uid]);expect((await db.query<{n:number}>('SELECT count(*)::int n FROM import_usage')).rows[0].n).toBe(6);});
  it('grátis não reserva áudio',async()=>{const {rows}=await db.query<{result:{allowed:boolean,code:string}}>("SELECT reserve_import_usage($1,'podcast',NULL,true) result",[uid]);expect(rows[0].result).toEqual({allowed:false,code:'PODCAST_PREMIUM_ONLY'});});
  it.each(['anon','authenticated'])('%s não altera nenhuma tabela de cobrança',async(role)=>{const {rows}=await db.query<{allowed:boolean}>("SELECT has_table_privilege($1,t, 'INSERT') OR has_table_privilege($1,t,'UPDATE') OR has_table_privilege($1,t,'DELETE') AS allowed FROM unnest(ARRAY['subscriptions','billing_events','premium_grants']) t",[role]);expect(rows).toHaveLength(3);expect(rows.every(r=>r.allowed===false)).toBe(true);});
  it.each(['anon','authenticated'])('%s não pode reservar importações diretamente',async(role)=>{const {rows}=await db.query<{allowed:boolean}>("SELECT has_function_privilege($1,'reserve_import_usage(uuid,text,text,boolean)','EXECUTE') allowed",[role]);expect(rows[0].allowed).toBe(false);});
});
describe('criação de gavettas personalizadas: RLS real',()=>{
  it('plano grátis não cria uma nova gavetta',async()=>{
    await db.exec('SET ROLE authenticated');
    await expect(db.query("INSERT INTO user_custom_drawers(user_id,name) VALUES($1,'Minha maratona')",[uid])).rejects.toThrow('row-level security');
  });
  it('assinante cria a própria gavetta',async()=>{
    await premium('active','1 day');
    await db.exec('SET ROLE authenticated');
    const {rows}=await db.query<{name:string}>("INSERT INTO user_custom_drawers(user_id,name) VALUES($1,'Minha maratona') RETURNING name",[uid]);
    expect(rows[0].name).toBe('Minha maratona');
  });
  it('assinante não cria gavetta em nome de outro usuário',async()=>{
    await premium('active','1 day');
    await db.exec('SET ROLE authenticated');
    await expect(db.query("INSERT INTO user_custom_drawers(user_id,name) VALUES($1,'Não autorizada')",['20000000-0000-0000-0000-000000000002'])).rejects.toThrow('row-level security');
  });
  it('gavetta existente continua legível após o fim do acesso premium',async()=>{
    await db.query("INSERT INTO user_custom_drawers(user_id,name) VALUES($1,'Já existente')",[uid]);
    await db.exec('SET ROLE authenticated');
    const {rows}=await db.query<{name:string}>('SELECT name FROM user_custom_drawers WHERE user_id=$1',[uid]);
    expect(rows).toEqual([{name:'Já existente'}]);
  });
});
