import { useEffect, useState } from "react";
import { useBillingQuote } from "@/hooks/useBillingQuote";
import { formatBRL, isFounderQuote } from "@/lib/billing";
import { Link, Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  ExternalLink,
  Loader2,
  Minus,
  RefreshCw,
  Settings,
} from "lucide-react";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { PremiumBadge } from "@/components/premium/PremiumBadge";
import { CheckoutDialog } from "@/components/premium/CheckoutDialog";
import { CheckoutSuccessView } from "@/components/premium/CheckoutSuccessView";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useAuth } from "@/hooks/useAuth";
import { PREMIUM_BENEFITS } from "@/lib/premiumCopy";
import type { BillingPlan } from "@/lib/billing";

const CARD_SESSION_KEY = "gavetta_card_checkout";
const CARD_TIMEOUT_MS = 120_000;

interface ComparisonRow {
  label: string;
  free: boolean | string;
  plus: boolean | string;
}

const COMPARISON_ROWS: ComparisonRow[] = [
  { label: "Gavettas, avaliações, episódios e amigos", free: true, plus: true },
  { label: "Resumo do ano e escolha de streamings", free: true, plus: true },
  { label: "Gavetta Mágica", free: false, plus: true },
  { label: "Ver e seguir as Coleções Gavetta", free: true, plus: true },
  { label: "Editar gavettas de amigos quando convidado", free: true, plus: true },
  { label: "Explorar, curtir e seguir gavettas públicas", free: true, plus: true },
  { label: "Eventos como o bolão do Meu Oscar", free: true, plus: true },
  { label: "Criar gavettas, deixar públicas e convidar amigos", free: false, plus: true },
  { label: "Personalizar as Coleções Gavetta", free: false, plus: true },
  { label: "Avisos de títulos novos no que você segue", free: false, plus: true },
  { label: "Sem anúncios", free: false, plus: true },
  { label: "Estatísticas e retrospectiva", free: false, plus: true },
  { label: "Alertas quando um título chega no seu streaming", free: false, plus: true },
  { label: "Selo Gavetta+ e temas", free: false, plus: true },
];

const PLUS_FAQS = [
  {
    q: "O que continua grátis?",
    a: "O essencial do Gavetta é grátis para sempre: Para Assistir, Assistindo e Assistidos, controle de episódios, avaliações e amigos. Gavettas personalizadas já criadas continuam acessíveis.",
  },
  {
    q: "Como cancelar?",
    a: "Você pode cancelar quando quiser sem multa. Seu acesso ao Gavetta+ continua ativo até o fim do período já pago, e oferecemos reembolso integral em até 7 dias.",
  },
  {
    q: "Quais são as formas de pagamento?",
    a: "O pagamento é feito pelo Asaas: Pix avulso anual, Pix Automático mensal ou cartão. A disponibilidade de cada forma aparece no pagamento. Não armazenamos dados do seu cartão nem seu CPF.",
  },
];

function renderCell(value: boolean | string, highlight = false) {
  if (typeof value === "string") {
    return (
      <span className={`text-xs font-medium ${highlight ? "text-foreground" : "text-muted-foreground"}`}>
        {value}
      </span>
    );
  }
  if (value) {
    return (
      <Check
        className={`mx-auto h-4 w-4 ${highlight ? "text-accent" : "text-primary"}`}
        aria-label="Incluído"
      />
    );
  }
  return <Minus className="mx-auto h-4 w-4 text-muted-foreground/50" aria-label="Não incluído" />;
}

function readPendingCardSession(): { startedAt: number; invoiceUrl: string } | null {
  try {
    const raw = window.sessionStorage.getItem(CARD_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { startedAt?: number; invoiceUrl?: string };
    if (typeof parsed.startedAt !== "number" || typeof parsed.invoiceUrl !== "string") return null;
    if (Date.now() - parsed.startedAt > 15 * 60_000) {
      window.sessionStorage.removeItem(CARD_SESSION_KEY);
      return null;
    }
    return { startedAt: parsed.startedAt, invoiceUrl: parsed.invoiceUrl };
  } catch {
    return null;
  }
}

export default function GavettaPlus() {
  const { enabled, isLoading: flagLoading } = useGavettaPlusEnabled();
  const { isPremium, subscription, isLoading: premiumLoading } = useIsPremium();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: quote } = useBillingQuote(!!user);
  // Oferta de fundador: com sessão, vale o que o servidor diz; sem sessão, anuncia a oferta (o checkout exige login).
  const founder = user ? isFounderQuote(quote) : true;
  const founderPrice = formatBRL(quote?.yearly ?? 39.9);

  const [selectedPlan, setSelectedPlan] = useState<BillingPlan>("yearly");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [hadCheckoutInSession, setHadCheckoutInSession] = useState(() => readPendingCardSession() !== null);
  const [justActivated, setJustActivated] = useState(false);
  const [pendingCard, setPendingCard] = useState(() => readPendingCardSession());
  const [cardTimedOut, setCardTimedOut] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Detecta ativação em tempo real após iniciar checkout nesta sessão
  useEffect(() => {
    if (isPremium && hadCheckoutInSession) {
      setJustActivated(true);
      setPendingCard(null);
      try {
        window.sessionStorage.removeItem(CARD_SESSION_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [isPremium, hadCheckoutInSession]);

  // Timeout de 2 minutos para confirmação do cartão após retorno
  useEffect(() => {
    if (!pendingCard || isPremium) return;
    const elapsed = Date.now() - pendingCard.startedAt;
    const remaining = CARD_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
      setCardTimedOut(true);
      return;
    }
    setCardTimedOut(false);
    const timer = window.setTimeout(() => setCardTimedOut(true), remaining);
    return () => window.clearTimeout(timer);
  }, [pendingCard, isPremium]);

  // Ao voltar para a aba depois do pagamento no Asaas, revalida o status
  useEffect(() => {
    if (!pendingCard || isPremium || !user?.id) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        queryClient.invalidateQueries({ queryKey: ["premium-status", user.id] });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pendingCard, isPremium, user?.id, queryClient]);

  if (flagLoading || premiumLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!enabled) {
    return <Navigate to="/" replace />;
  }

  const defaultName =
    (typeof user?.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    (typeof user?.user_metadata?.name === "string" && user.user_metadata.name) ||
    "";

  const handleCardCheckoutOpened = (invoiceUrl: string) => {
    const session = { startedAt: Date.now(), invoiceUrl };
    setPendingCard(session);
    setCardTimedOut(false);
    try {
      window.sessionStorage.setItem(CARD_SESSION_KEY, JSON.stringify(session));
    } catch {
      // ignore storage errors
    }
  };

  const periodEndFormatted = subscription?.current_period_end
    ? new Date(subscription.current_period_end).toLocaleDateString("pt-BR")
    : null;

  return (
    <div className="min-h-screen bg-background pb-24">
      <Helmet>
        <title>Gavetta+ · Gavetta</title>
        <meta name="description" content="Mais descobertas. Mais do seu cinema.." />
        <meta name="robots" content="noindex" />
      </Helmet>

      <Header />

      <main className="container mx-auto max-w-lg px-4 py-6 space-y-6">
        {justActivated ? (
          <CheckoutSuccessView />
        ) : isPremium ? (
          <Card className="border-accent/40 bg-card">
            <CardContent className="flex flex-col items-center gap-4 px-6 py-8 text-center">
              <PremiumBadge />
              <div className="space-y-1.5">
                <h1 className="font-heading text-2xl font-bold text-foreground">
                  Você já é Gavetta+
                </h1>
                <p className="text-sm text-muted-foreground">
                  {subscription
                    ? `Plano ${subscription.plan === "yearly" ? "anual" : "mensal"}${
                        periodEndFormatted ? ` · válido até ${periodEndFormatted}` : ""
                      }.`
                    : "Seu acesso ao Gavetta+ está ativo."}
                </p>
              </div>
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to="/conta/assinatura">
                  <Settings className="h-4 w-4 mr-2" aria-hidden="true" />
                  Gerenciar assinatura
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Topo */}
            <section className="space-y-3 text-center">
              <div className="flex justify-center">
                <PremiumBadge />
              </div>
              <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
                Mais descobertas. Mais do seu cinema.
              </h1>
              <p className="text-sm text-muted-foreground">
                O Gavetta+ amplia o que você já gosta: sugestões com a sua cara, coleções prontas, sua história em estatísticas e avisos dos seus streamings. O essencial continua grátis.
              </p>
            </section>

            <section className="grid gap-3" aria-label="Benefícios do Gavetta+">
              {PREMIUM_BENEFITS.map(benefit => (
                <Card key={benefit.feature} className="border-accent/20 p-4">
                  <h2 className="text-sm font-semibold">{benefit.title}</h2>
                  <p className="mt-1 text-sm font-medium">{benefit.description}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{benefit.detail}</p>
                </Card>
              ))}
            </section>

            {/* Banner de retorno do pagamento com cartão */}
            {pendingCard && !checkoutOpen && (
              <Card className="border-primary/40 bg-card">
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    {cardTimedOut ? (
                      <Clock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    ) : (
                      <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" aria-hidden="true" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        {cardTimedOut ? "Ainda aguardando confirmação" : "Confirmando pagamento…"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {cardTimedOut
                          ? "A confirmação do cartão pode levar alguns minutos. Assim que for aprovado, seu acesso será liberado automaticamente."
                          : "Assim que o Asaas confirmar seu cartão, esta página atualizará automaticamente."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={pendingCard.invoiceUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                        Abrir pagamento
                      </a>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        user?.id && queryClient.invalidateQueries({ queryKey: ["premium-status", user.id] })
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Verificar agora
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Seletor de planos */}
            <section className="space-y-3" aria-label="Escolha seu plano">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Planos Gavetta+">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === "yearly"}
                  onClick={() => setSelectedPlan("yearly")}
                  className={`relative flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                    selectedPlan === "yearly"
                      ? "border-accent bg-accent/10 ring-2 ring-accent/30"
                      : "border-border bg-card hover:border-accent/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-heading text-base font-bold text-foreground">Anual</span>
                    <Badge className="bg-accent text-accent-foreground hover:bg-accent text-[11px] font-semibold">
                      {founder ? "oferta de fundador" : "economize 37%"}
                    </Badge>
                  </div>
                  {founder ? (
                    <div className="mt-3">
                      <p className="text-2xl font-bold text-foreground">
                        {founderPrice}<span className="text-sm font-normal text-muted-foreground"> no 1º ano</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <span className="line-through">R$ 59,90</span> · depois, R$ 59,90/ano
                      </p>
                      <p className="mt-1 text-xs font-medium text-accent">
                        {quote ? `Restam ${quote.founderSlotsLeft} de ${quote.founderSlots} vagas` : "Para os 50 primeiros assinantes"}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3">
                      <p className="text-2xl font-bold text-foreground">
                        R$ 59,90<span className="text-sm font-normal text-muted-foreground">/ano</span>
                      </p>
                      <p className="text-xs text-muted-foreground">Aproximadamente R$ 4,99/mês · cobrança única anual</p>
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedPlan === "monthly"}
                  onClick={() => setSelectedPlan("monthly")}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                    selectedPlan === "monthly"
                      ? "border-primary bg-primary/10 ring-2 ring-primary/30"
                      : "border-border bg-card hover:border-primary/50"
                  }`}
                >
                  <span className="font-heading text-base font-bold text-foreground">Mensal</span>
                  <div className="mt-3">
                    <p className="text-2xl font-bold text-foreground">
                      R$ 7,90<span className="text-sm font-normal text-muted-foreground">/mês</span>
                    </p>
                    <p className="text-xs text-muted-foreground">Cobrança recorrente mensal</p>
                  </div>
                </button>
              </div>

              <Button size="lg" className="w-full" onClick={() => setCheckoutOpen(true)}>
                {selectedPlan === "yearly" ? (founder ? `Assinar por ${founderPrice} no 1º ano` : "Assinar por R$ 59,90/ano") : "Assinar por R$ 7,90/mês"}
              </Button>
              <p className="text-xs text-muted-foreground">Cancele quando quiser. Seu acesso continua até o fim do período pago. Reembolso integral em até 7 dias do primeiro pagamento.</p>
              <p className="text-xs text-muted-foreground">Cartão e Pix Automático mensal têm renovação recorrente. No Pix anual, você renova com uma nova cobrança.{founder && " Na oferta de fundador, o 1º ano é uma cobrança única (cartão ou Pix) e a renovação sai por R$ 59,90/ano, com nova cobrança."} <Link to="/termos-gavetta-plus" className="underline underline-offset-4">Veja os termos antes de assinar.</Link></p>
            </section>

            {/* Comparativo Grátis x Gavetta+ */}
            <section aria-label="Comparativo de planos">
              <Card className="bg-card">
                <CardContent className="p-4">
                  <div className="grid grid-cols-[1fr_64px_76px] items-center gap-2 border-b border-border pb-3 text-xs font-semibold">
                    <span className="text-muted-foreground">Recursos</span>
                    <span className="text-center text-muted-foreground">Grátis</span>
                    <span className="text-center text-foreground">Gavetta+</span>
                  </div>
                  <ul className="divide-y divide-border/60">
                    {COMPARISON_ROWS.map((row) => (
                      <li
                        key={row.label}
                        className="grid grid-cols-[1fr_64px_76px] items-center gap-2 py-3 text-sm"
                      >
                        <span className="text-foreground">{row.label}</span>
                        <span className="text-center">{renderCell(row.free)}</span>
                        <span className="text-center">{renderCell(row.plus, true)}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </section>

            {/* FAQ curto */}
            <section className="space-y-3" aria-label="Perguntas frequentes">
              <h2 className="font-heading text-lg font-bold text-foreground">Dúvidas rápidas</h2>
              <Accordion type="single" collapsible className="rounded-lg bg-card px-4">
                {PLUS_FAQS.map((item, idx) => (
                  <AccordionItem key={idx} value={`plus-faq-${idx}`} className="border-border/60 last:border-b-0">
                    <AccordionTrigger className="text-left text-sm font-semibold">
                      {item.q}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground">
                      {item.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </section>

            {/* Rodapé */}
            <footer className="space-y-2 pt-2 text-center text-xs text-muted-foreground">
              <p>Cancele quando quiser. Reembolso integral em até 7 dias.</p>
              <div className="flex items-center justify-center gap-4">
                <Link to="/termos-gavetta-plus" className="underline underline-offset-4 hover:text-foreground">Termos de Uso</Link>
                <Link to="/politica-de-privacidade" className="underline underline-offset-4 hover:text-foreground">Política de Privacidade</Link>
              </div>
            </footer>
          </>
        )}
      </main>

      <BottomNav />

      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        plan={selectedPlan}
        defaultName={defaultName}
        isPremium={isPremium}
        onCheckoutStarted={() => setHadCheckoutInSession(true)}
        onCardCheckoutOpened={handleCardCheckoutOpened}
      />

    </div>
  );
}