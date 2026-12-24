import { describe, expect, it } from 'vitest';
import { canRefund, canReactivate, renewalDue, nextPeriod, PRICES, CANCEL_REASONS } from '../../supabase/functions/_shared/billing/rules';
const now = Date.parse('2026-12-04T12:00:00Z');
describe('reembolso de 7 dias',()=>{
 it('permite até o instante exato do sétimo dia',()=>{expect(canRefund('2026-11-27T12:00:00Z',now)).toBe(true);});
 it('nega depois de sete dias',()=>{expect(canRefund('2026-11-27T11:59:59Z',now)).toBe(false);});
 it('não oferece reembolso sem primeiro pagamento',()=>{expect(canRefund(null,now)).toBe(false);});
 it('nega pagamento futuro',()=>{expect(canRefund('2026-12-05T12:00:00Z',now)).toBe(false);});
});
describe('acesso cancelado',()=>{
 it('permite reativar cancelada dentro do período',()=>{expect(canReactivate('canceled','2026-12-05T12:00:00Z',now)).toBe(true);});
 it('nega reativar no fim exato do acesso',()=>{expect(canReactivate('canceled','2026-12-04T12:00:00Z',now)).toBe(false);});
 it('nega reativação de reembolsada',()=>{expect(canReactivate('refunded','2026-12-05T12:00:00Z',now)).toBe(false);});
});
describe('renovação Pix anual',()=>{
 const sub = {plan:'yearly',payment_method:'pix',status:'active',cancel_at_period_end:false,current_period_end:'2026-12-11T12:00:00Z'};
 it('fica disponível sete dias antes',()=>{expect(renewalDue(sub,now)).toBe(true);});
 it('não cobra antes dos sete dias',()=>{expect(renewalDue(sub,now-1)).toBe(false);});
 it('não cria renovação cancelada',()=>{expect(renewalDue({...sub,cancel_at_period_end:true},now)).toBe(false);});
 it('não cobra cartão recorrente novamente por Pix',()=>{expect(renewalDue({...sub,payment_method:'credit_card',provider_subscription_id:'sub_1'},now)).toBe(false);});
 it('não cria Pix após expiração',()=>{expect(renewalDue({...sub,current_period_end:'2026-12-04T12:00:00Z'},now)).toBe(false);});
 it('mantém preço anual e mensal oficial no servidor',()=>{expect(PRICES).toEqual({monthly:7.90,yearly:59.90});});
 it('um ano preserva o início no fim do período pago',()=>{expect(nextPeriod('2026-12-11T12:00:00Z','yearly')).toBe('2027-12-11T12:00:00.000Z');});
 it('mês de 31 dias não pula fevereiro',()=>{expect(nextPeriod('2027-01-31T12:00:00Z','monthly')).toBe('2027-02-28T12:00:00.000Z');});
});
