import { describe, it, vi, beforeEach, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import SubscriptionAccount from './SubscriptionAccount';
const mocks = vi.hoisted(()=>({premium:vi.fn(),action:vi.fn()}));
vi.mock('@/hooks/useIsPremium',()=>({useIsPremium:mocks.premium}));
vi.mock('@/lib/gavettaPlus',()=>({useGavettaPlusEnabled:()=>({enabled:true,isLoading:false})}));
vi.mock('@/hooks/useAuth',()=>({useAuth:()=>({user:{id:'owned-user'}})}));
vi.mock('@/components/Header',()=>({Header:()=>null}));
vi.mock('@/components/BottomNav',()=>({BottomNav:()=>null}));
vi.mock('@/lib/subscriptionManagement',async importOriginal=>({...await importOriginal<typeof import('@/lib/subscriptionManagement')>(),subscriptionAction:mocks.action}));
function open(sub:Record<string,unknown>){mocks.premium.mockReturnValue({isLoading:false,isPremium:true,subscription:sub});return render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter><SubscriptionAccount/></MemoryRouter></QueryClientProvider></HelmetProvider>);}
const base={id:'owned',plan:'yearly',payment_method:'pix',status:'active',first_paid_at:new Date().toISOString(),current_period_end:'2027-12-04T12:00:00Z',cancel_at_period_end:false};
beforeEach(()=>{vi.clearAllMocks();mocks.action.mockResolvedValue({ok:true});});
describe('subscription action flow',()=>{
 it('refund is only sent after confirmation',async()=>{open(base);fireEvent.click(screen.getByRole('button',{name:'Pedir reembolso'}));expect(mocks.action).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Confirmar reembolso'}));await waitFor(()=>expect(mocks.action).toHaveBeenCalledWith('refund',{}));});
 it('reactivation only sends the server action, never a client price',async()=>{open({...base,status:'canceled',cancel_at_period_end:true});fireEvent.click(screen.getByRole('button',{name:'Reativar assinatura'}));fireEvent.click(screen.getByRole('button',{name:'Confirmar reativação'}));await waitFor(()=>expect(mocks.action).toHaveBeenCalledWith('reactivate',{}));});
 it('expired refund entitlement cannot trigger a refund from the page',()=>{open({...base,first_paid_at:new Date(Date.now()-8*86400000).toISOString()});expect(screen.queryByRole('button',{name:'Pedir reembolso'})).toBeNull();expect(mocks.action).not.toHaveBeenCalled();});
});
