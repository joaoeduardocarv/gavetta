// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
let db: PGlite;
const user = '10000000-0000-0000-0000-000000000001';
const collection = '20000000-0000-0000-0000-000000000001';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
  CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
  CREATE TABLE test_entitlements(user_id uuid PRIMARY KEY);
  CREATE FUNCTION public.is_premium(uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM test_entitlements WHERE user_id=$1) $$;
  CREATE TABLE oscar_categories(id uuid,sort_order int);
  CREATE TABLE oscar_nominees(tmdb_id int,title text,person_name text,image_url text,category_id uuid);
  CREATE TABLE user_custom_drawers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,name text,icon text);
  CREATE TABLE user_drawer_assignments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,drawer_id text,production_id text,production_type text,production_data jsonb,position int);`);
  for (const file of ['0029_curated_drawers','0030_curated_drawers_policy_perf','0031_copy_curated_drawer'])
    await db.exec(readFileSync(`drizzle/migrations/${file}.sql`,'utf8'));
  await db.query(`INSERT INTO curated_drawers(id,slug,name) VALUES($1,'test','Coleção teste')`,[collection]);
  for (const [id,pos] of [[11,1],[22,2]]) await db.query(`INSERT INTO curated_drawer_items(drawer_id,media_type,tmdb_id,title,position) VALUES($1,'movie',$2::integer,'Filme '||($2::integer)::text,$3)`,[collection,id,pos]);
},30000);
beforeEach(async()=>{
 await db.exec('DELETE FROM user_drawer_assignments; DELETE FROM user_custom_drawers; DELETE FROM test_entitlements;');
 await db.query("SELECT set_config('test.uid',$1,false)",[user]);
});
afterAll(async()=>{await db.close();});
it('recusa cópia para usuário grátis',async()=>{
 await expect(db.query('SELECT copy_curated_drawer($1)',[collection])).rejects.toThrow('Recurso do Gavetta+');
 expect((await db.query('SELECT * FROM user_custom_drawers')).rows).toHaveLength(0);
});
it('copia a coleção inteira com ordem e sem mudar gavettas existentes',async()=>{
 await db.query('INSERT INTO test_entitlements VALUES($1)',[user]);
 await db.query(`INSERT INTO user_custom_drawers(user_id,name) VALUES($1,'Existente')`,[user]);
 const result = await db.query<{id:string}>('SELECT copy_curated_drawer($1) id',[collection]);
 const rows = (await db.query<{production_id:string}>('SELECT production_id FROM user_drawer_assignments WHERE drawer_id=$1 ORDER BY position',[result.rows[0].id])).rows;
 expect(rows.map(r=>r.production_id)).toEqual(['movie-11','movie-22']);
 expect((await db.query('SELECT * FROM user_custom_drawers')).rows).toHaveLength(2);
});
it('repetir a cópia retorna a mesma gavetta sem duplicar títulos',async()=>{
 await db.query('INSERT INTO test_entitlements VALUES($1)',[user]);
 const first = await db.query('SELECT copy_curated_drawer($1) id',[collection]);
 expect((await db.query('SELECT copy_curated_drawer($1) id',[collection])).rows).toEqual(first.rows);
 expect((await db.query('SELECT * FROM user_drawer_assignments')).rows).toHaveLength(2);
});
it('não copia coleção oculta',async()=>{
 await db.query('INSERT INTO test_entitlements VALUES($1)',[user]);
 await db.query('UPDATE curated_drawers SET is_published=false WHERE id=$1',[collection]);
 try { await expect(db.query('SELECT copy_curated_drawer($1)',[collection])).rejects.toThrow('Coleção indisponível'); }
 finally { await db.query('UPDATE curated_drawers SET is_published=true WHERE id=$1',[collection]); }
});
it('recusa sem sessão',async()=>{
 await db.exec("SELECT set_config('test.uid','',false)");
 await expect(db.query('SELECT copy_curated_drawer($1)',[collection])).rejects.toThrow('Não autenticado');
});

it('grátis não lê coleções nem itens pela tabela',async()=>{
 await db.exec('SET ROLE authenticated');
 try {
  expect((await db.query('SELECT * FROM curated_drawers')).rows).toHaveLength(0);
  expect((await db.query('SELECT * FROM curated_drawer_items')).rows).toHaveLength(0);
 } finally { await db.exec('RESET ROLE'); }
});
it('assinante lê coleções publicadas e seus títulos',async()=>{
 await db.query('INSERT INTO test_entitlements VALUES($1)',[user]);
 await db.exec('SET ROLE authenticated');
 try {
  expect((await db.query('SELECT * FROM curated_drawers WHERE id=$1',[collection])).rows).toHaveLength(1);
  expect((await db.query('SELECT * FROM curated_drawer_items WHERE drawer_id=$1',[collection])).rows).toHaveLength(2);
 } finally { await db.exec('RESET ROLE'); }
});
