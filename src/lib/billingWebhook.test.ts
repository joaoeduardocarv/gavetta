// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as crypto from 'node:crypto';
import ts from 'typescript';
import * as privacy from '../../supabase/functions/_shared/billing/privacy';
import * as rules from '../../supabase/functions/_shared/billing/rules';

function harness() {
  const events = new Map<string,any>();
  const sub:any = {id:'row',user_id:'10000000-0000-0000-0000-000000000001',plan:'monthly',payment_method:'credit_card',status:'pending',provider_subscription_id:'sub_1',provider_payment_id:'pay_1',first_paid_at:null};
  const notifications:any[] = []; const features:any[] = []; let writes=0;
  const service = {from:(table:string)=>{
    let op='select'; let values:any; const filters:Record<string,any>={};
    const chain:any = {insert:(v:any)=>{op='insert';values=v;return chain;},update:(v:any)=>{op='update';values=v;return chain;},select:()=>chain,eq:(k:string,v:any)=>{filters[k]=v;return chain;},order:()=>chain,limit:()=>chain,
      single:()=>execute(),maybeSingle:()=>execute(),then:(resolve:any,reject:any)=>execute().then(resolve,reject)};
    async function execute() {
      if(table==='billing_events') {
        if(op==='insert'){if(events.has(values.provider_event_id))return {error:{code:'23505'}};const row={...values,id:`event-${events.size}`,processed_at:null,error:null};events.set(values.provider_event_id,row);return {data:row};}
        const row=[...events.values()].find(e=>filters.id ? e.id===filters.id : e.provider_event_id===filters.provider_event_id);
        if(op==='update' && row)Object.assign(row,values);return {data:row};
      }
      if(table==='subscriptions'){if(op==='update'){Object.assign(sub,values);writes++;}return {data:sub};}
      if(op==='insert')(table==='notifications'?notifications:features).push(values);
      return {data:null};
    } return chain;
  }};
  let callback:(req:Request)=>Promise<Response> = async()=>new Response();
  const js=ts.transpileModule(readFileSync('supabase/functions/billing-webhook/index.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const log=vi.fn();
  runInNewContext(js,{Response,Request,exports:{},require:(id:string)=>id==='node:crypto'?crypto:id.includes('privacy')?privacy:id.includes('rules')?rules:id.includes('service')?{withLock:async(_:unknown,_id:unknown,fn:()=>Promise<unknown>)=>fn()}:id.endsWith('/cors')?{corsHeaders:{}}:{createClient:()=>service},Deno:{serve:(fn:typeof callback)=>{callback=fn;},env:{get:()=> 'test-only-token'}},Date,console:{error:log}});
  const send=(token='test-only-token',body:any={id:'evt_1',event:'PAYMENT_CONFIRMED',payment:{id:'pay_1',subscription:'sub_1',paymentDate:'2026-12-09',value:7.90}})=>callback(new Request('http://localhost',{method:'POST',headers:{'asaas-access-token':token},body:JSON.stringify(body)}));
  return {send,events,sub,notifications,features,writes:()=>writes,log};
}
describe('webhook real de cobrança',()=>{
  it('token inválido responde 401 sem registrar ou ativar',async()=>{const h=harness();expect((await h.send('invalid')).status).toBe(401);expect(h.events.size).toBe(0);expect(h.writes()).toBe(0);});
  it('token ausente responde 401',async()=>{const h=harness();expect((await h.send('')).status).toBe(401);expect(h.events.size).toBe(0);});
  it('o mesmo evento duas vezes ativa e notifica apenas uma vez',async()=>{const h=harness();expect((await h.send()).status).toBe(200);expect((await h.send()).status).toBe(200);expect(h.events.size).toBe(1);expect(h.sub.status).toBe('active');expect(h.writes()).toBe(1);expect(h.notifications).toHaveLength(1);expect(h.features).toHaveLength(1);});
  it('CONFIRMED seguido de RECEIVED da mesma cobrança não estende acesso nem duplica conversão',async()=>{const h=harness();await h.send();const end=h.sub.current_period_end;await h.send('test-only-token',{id:'evt_2',event:'PAYMENT_RECEIVED',payment:{id:'pay_1',subscription:'sub_1',paymentDate:'2026-12-10'}});expect(h.sub.current_period_end).toBe(end);expect(h.features).toHaveLength(1);expect(h.writes()).toBe(1);});
  it('não persiste CPF, dados do cartão ou identidade recebidos do Asaas',async()=>{const h=harness();await h.send('test-only-token',{id:'evt_1',event:'PAYMENT_CONFIRMED',payment:{id:'pay_1',subscription:'sub_1',cpfCnpj:'sensitive-cpf',creditCard:{number:'sensitive-card'},customerData:{name:'sensitive-name'}}});const stored=JSON.stringify([...h.events.values()]);expect(stored).not.toContain('sensitive-');expect(h.log).not.toHaveBeenCalled();});
  it('evento sem ID é recusado e não altera a assinatura',async()=>{const h=harness();expect((await h.send('test-only-token',{event:'PAYMENT_CONFIRMED'})).status).toBe(400);expect(h.writes()).toBe(0);});
});