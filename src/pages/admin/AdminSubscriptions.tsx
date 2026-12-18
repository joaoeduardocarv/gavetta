import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { format } from "date-fns";
import { AlertTriangle, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { FEATURE_LABELS } from "@/components/admin/featureLabels";

type Metrics = {
  active_total: number; active_monthly: number; active_yearly: number; mrr: number;
  revenue_month: number; payments_month: number; active_30d: number;
  churned_month: number; churn_base: number; refunds_month: number; refunds_value_month: number; grants_active: number;
  funnel: { paywall_view: number; checkout_start: number; checkout_success: number; by_feature: { feature: string; views: number; users: number }[] };
  mrr_weekly: { week: string; mrr: number; subscribers: number }[];
  errors: { id: string; provider_event_id: string; event_type: string; error: string; created_at: string; payload: unknown }[];
};

const brl = (n: number) => Number(n ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1).replace(".", ",")}%` : "Sem dado");
const fmtDate = (d?: string | null) => (d ? format(new Date(d), "dd/MM/yyyy") : "—");
const STATUS: Record<string, string> = { pending: "Pendente", active: "Ativa", past_due: "Atrasada", canceled: "Cancelada", expired: "Expirada", refunded: "Reembolsada" };
const PLAN: Record<string, string> = { monthly: "Mensal", yearly: "Anual" };
const METHOD: Record<string, string> = { pix: "Pix", pix_automatico: "Pix Automático", credit_card: "Cartão" };
const PAYWALL: Record<string, string> = { stats: "Estatísticas", import: "Importação", streaming_alerts: "Alertas de streaming", themes: "Temas" };

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card><CardContent className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </CardContent></Card>
  );
}

function FilterSelect({ value, onChange, options, all }: { value: string; onChange: (v: string) => void; options: Record<string, string>; all: string }) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {Object.entries(options).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export default function AdminSubscriptions() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "", status = params.get("status") ?? "", plan = params.get("plan") ?? "";
  const method = params.get("method") ?? "", from = params.get("from") ?? "", to = params.get("to") ?? "";
  const set = (k: string, v: string) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };

  const metrics = useQuery({
    queryKey: ["admin-billing-metrics"],
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_billing_metrics"); if (error) throw error; return data as unknown as Metrics; },
  });
  const list = useQuery({
    queryKey: ["admin-subscriptions", q],
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_subscription_list", { _query: q || null, _limit: 500 }); if (error) throw error; return data ?? []; },
  });

  const rows = useMemo(() => (list.data ?? []).filter((r) =>
    (!status || r.status === status) && (!plan || r.plan === plan) && (!method || r.payment_method === method) &&
    (!from || r.created_at.slice(0, 10) >= from) && (!to || r.created_at.slice(0, 10) <= to)), [list.data, status, plan, method, from, to]);

  const m = metrics.data;
  if (metrics.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (metrics.isError || !m) return <p className="text-sm text-destructive">Não foi possível carregar as métricas de assinaturas.</p>;

  const steps = [
    { key: "paywall_view", n: m.funnel.paywall_view },
    { key: "checkout_start", n: m.funnel.checkout_start },
    { key: "checkout_success", n: m.funnel.checkout_success },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Assinaturas</h2>
        <p className="text-sm text-muted-foreground">Gavetta+ · cortesias não entram nas contagens ({m.grants_active} ativas).</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <Stat label="Assinantes ativos" value={m.active_total} hint={`${m.active_monthly} mensal · ${m.active_yearly} anual`} />
        <Stat label="MRR" value={brl(m.mrr)} hint="Mensal + anual/12, sem cancelamentos agendados" />
        <Stat label="Receita confirmada no mês" value={brl(m.revenue_month)} hint={`${m.payments_month} pagamentos`} />
        <Stat label="Conversão" value={pct(m.active_total, m.active_30d)} hint={`Ativos / ${m.active_30d} usuários ativos 30d`} />
        <Stat label="Churn do mês" value={pct(m.churned_month, m.churn_base)} hint={`${m.churned_month} saíram`} />
        <Stat label="Reembolsos no mês" value={m.refunds_month} hint={brl(m.refunds_value_month)} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base">Funil do mês (usuários únicos)</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {steps.map((s, i) => (
              <div key={s.key}>
                <div className="flex justify-between text-sm">
                  <span>{FEATURE_LABELS[s.key]}</span>
                  <span className="font-semibold">{s.n}{i > 0 && <span className="text-muted-foreground font-normal"> · {pct(s.n, steps[i - 1].n)}</span>}</span>
                </div>
                <div className="h-2 rounded bg-muted mt-1"><div className="h-2 rounded bg-primary" style={{ width: `${steps[0].n ? (s.n / steps[0].n) * 100 : 0}%` }} /></div>
              </div>
            ))}
            <div className="pt-2 border-t border-border">
              <p className="text-xs text-muted-foreground mb-2">Paywall por recurso</p>
              {m.funnel.by_feature.length === 0 ? <p className="text-sm text-muted-foreground">Sem dado</p> :
                m.funnel.by_feature.map((f) => (
                  <div key={f.feature} className="flex justify-between text-sm"><span>{PAYWALL[f.feature] ?? f.feature}</span><span>{f.views} vistas · {f.users} usuários</span></div>
                ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">MRR por semana</CardTitle></CardHeader>
          <CardContent>
            <ChartContainer config={{ mrr: { label: "MRR", color: "hsl(var(--primary))" } }} className="h-64 w-full">
              <AreaChart data={m.mrr_weekly.map((w) => ({ ...w, mrr: Number(w.mrr), label: format(new Date(w.week + "T12:00:00"), "dd/MM") }))}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={50} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area dataKey="mrr" type="monotone" stroke="var(--color-mrr)" fill="var(--color-mrr)" fillOpacity={0.2} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Todas as assinaturas</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col sm:flex-row flex-wrap gap-2">
            <Input placeholder="Buscar por @handle ou nome" value={q} onChange={(e) => set("q", e.target.value)} className="sm:w-56" />
            <FilterSelect value={status} onChange={(v) => set("status", v)} options={STATUS} all="Todos os status" />
            <FilterSelect value={plan} onChange={(v) => set("plan", v)} options={PLAN} all="Todos os planos" />
            <FilterSelect value={method} onChange={(v) => set("method", v)} options={METHOD} all="Todos os métodos" />
            <Input type="date" aria-label="Criada a partir de" value={from} onChange={(e) => set("from", e.target.value)} className="sm:w-40" />
            <Input type="date" aria-label="Criada até" value={to} onChange={(e) => set("to", e.target.value)} className="sm:w-40" />
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Usuário</TableHead><TableHead>Status</TableHead><TableHead>Plano</TableHead><TableHead>Método</TableHead>
                <TableHead>Criada</TableHead><TableHead>1º pagamento</TableHead><TableHead>Fim do período</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {list.isLoading ? <TableRow><TableCell colSpan={7}>Carregando…</TableCell></TableRow> :
                  rows.length === 0 ? <TableRow><TableCell colSpan={7} className="text-muted-foreground">Nenhuma assinatura encontrada.</TableCell></TableRow> :
                  rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell><Link to={`/admin/usuarios/${r.user_id}`} className="font-medium hover:underline">{r.handle ? `@${r.handle}` : r.username ?? r.user_id.slice(0, 8)}</Link></TableCell>
                      <TableCell><Badge variant={r.status === "active" ? "default" : "secondary"}>{STATUS[r.status] ?? r.status}</Badge>{r.cancel_at_period_end && r.status !== "refunded" && <span className="block text-xs text-muted-foreground">cancela no fim</span>}</TableCell>
                      <TableCell>{PLAN[r.plan] ?? r.plan}</TableCell>
                      <TableCell>{METHOD[r.payment_method] ?? r.payment_method}</TableCell>
                      <TableCell>{fmtDate(r.created_at)}</TableCell>
                      <TableCell>{fmtDate(r.first_paid_at)}</TableCell>
                      <TableCell>{fmtDate(r.current_period_end)}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" />Eventos de cobrança com erro</CardTitle></CardHeader>
        <CardContent>
          {m.errors.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum erro registrado.</p> : (
            <div className="space-y-2">
              {m.errors.map((e) => (
                <details key={e.id} className="rounded border border-border p-3 text-sm">
                  <summary className="cursor-pointer flex flex-wrap gap-x-3 gap-y-1">
                    <span className="font-mono text-xs">{format(new Date(e.created_at), "dd/MM HH:mm")}</span>
                    <Badge variant="outline">{e.event_type}</Badge>
                    <span className="text-destructive">{e.error}</span>
                  </summary>
                  <p className="text-xs text-muted-foreground mt-2">ID do evento: {e.provider_event_id}</p>
                  <pre className="mt-2 max-h-64 overflow-auto rounded bg-muted p-2 text-xs">{JSON.stringify(e.payload, null, 2)}</pre>
                </details>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
