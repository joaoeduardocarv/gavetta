/// <reference types="node" />
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';
import * as rules from '../../supabase/functions/_shared/billing/rules';
// Execute the real deployed entrypoints with only network/database boundaries replaced.
function endpoint(name:string, service:Record<string,unknown>) {
 let callback: (req:Request)=>Promise<Response> = async()=>new Response();
 const source = readFileSync(`supabase/functions/${name}/index.ts`,'utf8');
 const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 runInNewContext(js,{exports:{},require:(id:string)=>id.includes('zod')?{z}:id.includes('rules')?rules:service,Deno:{serve:(fn:typeof callback)=>{callback=fn;}},Date,console});
 return callback;
}
let sub:any;
const asaas = vi.fn(); const patch = vi.fn(); const cancelAtProvider=vi.fn(); const logAction=vi.fn();
class BillingError extends Error {constructor(public status:number,message:string){super(message);}}
const service = {authenticate:async()=>({service:{},user:{id:'owner'}}),loadSubscription:async()=>sub,withLock:async(_:unknown,_id:unknown,fn:()=>Promise<unknown>)=>fn(),asaas,patch,cancelAtProvider,logAction,BillingError,handler:(fn:unknown)=>fn,json:(d:unknown)=>new Response(JSON.stringify(d))};
const request=(body={})=>new Request('http://localhost',{method:'POST',body:JSON.stringify(body)});
beforeEach(()=>{vi.clearAllMocks();sub={id:'row',user_id:'owner',plan:'yearly',payment_method:'credit_card',status:'active',provider_customer_id:'cus_owned',provider_subscription_id:'sub_owned',provider_payment_id:'pay_owned',first_paid_at:new Date().toISOString(),current_period_end:'2027-12-04T12:00:00Z',cancel_at_period_end:false};});
describe('server subscription actions',()=>{
 it('cancels at Asaas before saving canceled state without changing paid period',async()=>{
 const res=await endpoint('billing-cancel',service)(request({reason:'price',detail:'Meu orçamento'}));expect(res.status).toBe(200);
 expect(cancelAtProvider).toHaveBeenCalledWith(sub);expect(patch).toHaveBeenCalledWith({},'row',{status:'canceled',cancel_at_period_end:true});
 expect(cancelAtProvider.mock.invocationCallOrder[0]).toBeLessThan(patch.mock.invocationCallOrder[0]);
 expect(logAction).toHaveBeenCalledWith({},sub,'SUBSCRIPTION_CANCEL_REQUESTED',{reason:'price',detail:'Meu orçamento'},'sub_owned');
 });
 it('never marks canceled after a provider cancellation failure',async()=>{cancelAtProvider.mockRejectedValueOnce(new Error('network'));await expect(endpoint('billing-cancel',service)(request({reason:'price'}))).rejects.toThrow('network');expect(patch).not.toHaveBeenCalled();});
 it('rejects an unknown cancellation reason',async()=>{await expect(endpoint('billing-cancel',service)(request({reason:'spoofed'}))).rejects.toMatchObject({status:400});expect(cancelAtProvider).not.toHaveBeenCalled();});
 it('rejects a refund older than seven days before accessing Asaas',async()=>{sub.first_paid_at=new Date(Date.now()-8*86400000).toISOString();await expect(endpoint('billing-refund',service)(request())).rejects.toMatchObject({status:403});expect(asaas).not.toHaveBeenCalled();});
 it('requests a full refund of the owned charge and waits for webhook to end access',async()=>{
 asaas.mockResolvedValueOnce({id:'pay_owned',status:'RECEIVED'}).mockResolvedValueOnce({});
 await endpoint('billing-refund',service)(request());expect(asaas).toHaveBeenNthCalledWith(2,'payments/pay_owned/refund',{method:'POST',body:{}});
 expect(patch).toHaveBeenCalledWith({},'row',expect.objectContaining({cancel_at_period_end:true,status:'canceled',refund_requested_at:expect.any(String)}));
 expect(patch.mock.calls[0][2]).not.toHaveProperty('current_period_end');
 });
 it('does not issue a second refund when already requested',async()=>{sub.refund_requested_at=new Date().toISOString();await endpoint('billing-refund',service)(request());expect(asaas).not.toHaveBeenCalled();});
 it('reactivates annual Pix without creating an automatic charge',async()=>{sub.status='canceled';sub.payment_method='pix';await endpoint('billing-reactivate',service)(request());expect(asaas).not.toHaveBeenCalled();expect(patch).toHaveBeenCalledWith({},'row',expect.objectContaining({status:'active',cancel_at_period_end:false}));});
 it('recreates card subscription at end of paid access with server price',async()=>{sub.status='canceled';asaas.mockResolvedValueOnce({data:[]}).mockResolvedValueOnce({id:'sub_new'}).mockResolvedValueOnce({data:[{id:'pay_new',status:'PENDING',invoiceUrl:'https://sandbox.asaas.com/i/owned'}]});await endpoint('billing-reactivate',service)(request({value:1}));expect(asaas).toHaveBeenNthCalledWith(2,'subscriptions',{method:'POST',body:expect.objectContaining({value:59.90,cycle:'YEARLY',nextDueDate:'2027-12-04',customer:'cus_owned'})});});
 it('recreates Pix Automatic with a new consent QR and preserves paid access',async()=>{sub.status='canceled';sub.payment_method='pix_automatico';sub.plan='monthly';asaas.mockResolvedValueOnce({data:[],hasMore:false}).mockResolvedValueOnce({id:'auth_new',payload:'pix-consent',encodedImage:'image'});await endpoint('billing-reactivate',service)(request());expect(asaas).toHaveBeenNthCalledWith(2,'pix/automatic/authorizations',{method:'POST',body:expect.objectContaining({frequency:'MONTHLY',value:7.90,startDate:'2027-12-04',customerId:'cus_owned'})});expect(patch).toHaveBeenCalledWith({},'row',expect.objectContaining({provider_authorization_id:'auth_new',reactivation_pix_payload:'pix-consent'}));expect(patch.mock.calls[0][2]).not.toHaveProperty('current_period_end');expect(patch.mock.calls[0][2]).not.toHaveProperty('status');});
 it('reuses an already created replacement subscription on retry',async()=>{sub.status='canceled';asaas.mockResolvedValueOnce({data:[{id:'sub_new',status:'ACTIVE'}]}).mockResolvedValueOnce({data:[]});await endpoint('billing-reactivate',service)(request());expect(asaas).not.toHaveBeenCalledWith('subscriptions',expect.anything());});
});
