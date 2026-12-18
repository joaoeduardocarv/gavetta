import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, Archive, CheckCircle2, Film, Sparkles, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { LandingTryIt } from "./LandingTryIt";
import { PREMIUM_BENEFITS, PLAN_COMPARISON } from "@/lib/premiumCopy";
import { trackEvent } from "@/hooks/useAnalytics";
import logo from "@/assets/gavettalogo.png";
import mockup from "@/assets/landing-mockup-app.png";
import mockupSmall from "@/assets/landing-mockup-app-360.png";
import series from "@/assets/landing-mockup-series.png";
import social from "@/assets/landing-mockup-social.png";

const faqs = [
  { q: "Preciso assinar para usar o Gavetta?", a: "Não. O essencial é grátis: Para Assistir, Assistindo e Assistidos, avaliações, acompanhamento de episódios, amigos e 5 importações por IA por mês. O Gavetta+ é opcional." },
  { q: "Para quem vale a pena o Gavetta+?", a: "Para quem quer descobrir títulos com a Gavetta Mágica, copiar coleções prontas, explorar estatísticas completas, receber alertas dos seus streamings e importar sem o limite mensal." },
  { q: "Como a Gavetta Mágica conhece meu gosto?", a: "Ela usa suas avaliações para sugerir filmes e séries. Para começar, você precisa de pelo menos 10 títulos com nota em Assistidos. Você também escolhe tipo, gênero e disponibilidade antes de revelar a sugestão." },
  { q: "Como funciona o plano anual?", a: "O plano anual custa R$ 59,90 por ano, cobrado em uma única vez. Isso equivale a aproximadamente R$ 4,99 por mês. O mensal custa R$ 7,90 por mês. O Pix anual é renovado por uma nova cobrança; cartão e Pix Automático mensal têm renovação recorrente." },
  { q: "O que acontece se eu cancelar?", a: "Você mantém o acesso até o fim do período pago. Suas gavettas e avaliações continuam na sua conta, com os recursos gratuitos. Há reembolso integral em até 7 dias do primeiro pagamento, conforme os termos." },
  { q: "Onde são tratados os dados de pagamento?", a: "O pagamento é processado pelo Asaas. O Gavetta não armazena CPF nem dados do cartão. Você pode consultar os termos e a Política de Privacidade antes de assinar." },
];

// Depoimentos provisórios: substituir pelos relatos reais antes da publicação.
const testimonials = [
  {
    quote: "Finalmente um app que entende que séries têm episódios! Não preciso mais usar planilha pra controlar o que assisti.",
    author: "Marina S.",
    role: "Cinéfila e maratonista",
  },
  {
    quote: "Como crítico de cinema brasileiro, achei minha casa. O foco em produções nacionais é exatamente o que faltava.",
    author: "Rafael C.",
    role: "Crítico independente",
  },
  {
    quote: "Recomendo um filme pro meu grupo no Gavetta e todo mundo vê. Virou nossa rede social cinéfila.",
    author: "Juliana M.",
    role: "Usuária desde o beta",
  },
];

function Actions({ location }: { location: string }) {
  return <div className="flex flex-col gap-3 sm:flex-row">
    <Button asChild size="lg" className="shadow-glow" onClick={() => trackEvent("cta_click", { location, action: "signup" })}>
      <Link to="/auth?tab=signup">Criar conta grátis <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" /></Link>
    </Button>
    <Button asChild size="lg" variant="outline" onClick={() => trackEvent("gavetta_plus_interest", { location })}>
      <Link to="/gavetta-plus">Conhecer o Gavetta+</Link>
    </Button>
  </div>;
}

/** Rendered only through Welcome's existing admin/global rollout gate. */
export function LaunchWelcome() {
  return <div className="min-h-screen bg-background text-foreground">
    <Helmet>
      <title>Gavetta · Seu cinema, suas séries, suas gavettas</title>
      <meta name="description" content="Organize filmes e séries, acompanhe episódios e troque descobertas com amigos. O essencial é grátis. Conheça os benefícios do Gavetta+." />
      <meta property="og:title" content="Gavetta · Seu cinema, suas séries, suas gavettas" />
      <meta property="og:description" content="O essencial é grátis. O Gavetta+ amplia sua experiência com mais descobertas, estatísticas e alertas dos seus streamings." />
      <link rel="canonical" href="https://gavetta.com.br/welcome" />
      <script type="application/ld+json">{JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(item => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) })}</script>
    </Helmet>
    <div className="border-b border-primary/20 bg-primary/10 px-4 py-2 text-center text-xs">O essencial é grátis. O Gavetta+ amplia sua experiência.</div>
    <header className="sticky top-0 z-50 border-b border-border/40 bg-background/95 backdrop-blur-xl">
      <div className="container mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/welcome" aria-label="Gavetta, início"><img src={logo} alt="Gavetta" className="h-6 dark:brightness-0 dark:invert" /></Link>
        <nav aria-label="Navegação principal" className="flex items-center gap-1 sm:gap-3">
          <Link to="/gavetta-plus" className="text-xs font-medium text-accent sm:text-sm" onClick={() => trackEvent("gavetta_plus_interest", { location: "navigation" })}>Gavetta+</Link>
          <Button asChild size="sm" variant="ghost"><Link to="/auth">Entrar</Link></Button>
          <Button asChild size="sm" className="hidden sm:inline-flex"><Link to="/auth?tab=signup">Criar conta grátis</Link></Button>
        </nav>
      </div>
    </header>
    <main>
      <section className="container mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 lg:grid-cols-[1.3fr_1fr] lg:py-24">
        <div>
          <p className="mb-5 text-sm font-medium text-accent">Feito no Brasil. Para quem gosta de assistir.</p>
          <h1 className="font-heading text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Tudo o que você quer assistir merece uma <span className="text-primary">gavetta.</span></h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">Guarde os filmes que não quer esquecer, acompanhe cada episódio e troque descobertas com amigos. Seu cinema, suas séries, suas gavettas.</p>
          <div className="mt-8"><Actions location="hero" /></div>
          <p className="mt-4 text-xs text-muted-foreground">Comece grátis, sem cartão. Assine o Gavetta+ se quiser ir além.</p>
        </div>
        <div className="mx-auto w-full max-w-[280px] rounded-[2.5rem] border-[10px] border-foreground/10 bg-card shadow-2xl">
          <img src={mockup} srcSet={`${mockupSmall} 360w, ${mockup} 390w`} sizes="280px" alt="Gavettas de filmes organizadas no Gavetta" width={390} height={844} className="w-full rounded-[1.8rem]" />
        </div>
      </section>
      <section className="border-y border-border/40 bg-card/40 py-14" aria-labelledby="how-title">
        <div className="container mx-auto max-w-6xl px-4">
          <h2 id="how-title" className="font-heading text-3xl font-bold">Guarde. Assista. Compartilhe.</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[{ icon: Archive, title: "Guarde sua próxima sessão", text: "Organize Para Assistir, Assistindo e Assistidos. Suas próximas sessões, sempre no lugar." }, { icon: Film, title: "Acompanhe sem se perder", text: "Marque episódios, avalie filmes e séries e encontre o ponto em que sua maratona parou." }, { icon: Users, title: "Uma boa descoberta rende conversa", text: "Veja as atividades dos amigos, envie recomendações e participe de gavettas compartilhadas." }].map(item => <div key={item.title}><item.icon className="mb-4 h-6 w-6 text-accent" aria-hidden="true" /><h3 className="font-semibold">{item.title}</h3><p className="mt-2 text-sm text-muted-foreground">{item.text}</p></div>)}
          </div>
        </div>
      </section>
      <LandingTryIt />
      <section className="container mx-auto max-w-6xl px-4 py-16" aria-labelledby="free-title">
        <div className="max-w-2xl"><p className="text-sm font-medium text-accent">Seu lugar no Gavetta</p><h2 id="free-title" className="mt-3 font-heading text-3xl font-bold sm:text-4xl">O essencial continua grátis.</h2><p className="mt-4 text-muted-foreground">Gavettas, avaliações, episódios e amigos fazem parte da sua conta gratuita. O cinema brasileiro também tem seu espaço, ao lado das descobertas do mundo todo.</p></div>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {[{ image: series, title: "Sua maratona, episódio por episódio", text: "Acompanhe temporadas e registre suas notas sem deixar suas séries para trás." }, { image: social, title: "Cinema é melhor quando vira conversa", text: "Troque recomendações e acompanhe o que seus amigos estão assistindo." }].map(item => <Card key={item.title} className="flex items-center gap-5 overflow-hidden p-5"><img src={item.image} alt={item.title} loading="lazy" width={390} height={844} className="w-20 shrink-0 rounded-lg sm:w-28" /><div><h3 className="font-semibold">{item.title}</h3><p className="mt-2 text-sm text-muted-foreground">{item.text}</p></div></Card>)}
        </div>
      </section>
      <section className="border-y border-accent/20 bg-accent/5 py-16" aria-labelledby="plus-title">
        <div className="container mx-auto max-w-6xl px-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-accent"><Sparkles className="h-4 w-4" aria-hidden="true" /> Gavetta+</p>
          <h2 id="plus-title" className="mt-3 font-heading text-3xl font-bold sm:text-5xl">Mais descobertas. Mais do seu cinema.</h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">Uma extensão do que você já gosta no Gavetta. Para encontrar sua próxima sessão, conhecer seu gosto e dar mais personalidade às suas gavettas.</p>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PREMIUM_BENEFITS.map(item => <Card key={item.feature} className="flex flex-col border-accent/20 bg-card p-6"><h3 className="text-lg font-semibold">{item.title}</h3><p className="mt-3 font-medium">{item.description}</p><p className="mt-2 text-sm text-muted-foreground">{item.detail}</p><Link to="/gavetta-plus" className="mt-auto pt-5 text-sm font-medium text-accent underline underline-offset-4" onClick={() => trackEvent("gavetta_plus_interest", { location: "benefits", feature: item.feature })}>Conhecer este benefício</Link></Card>)}
          </div>
        </div>
      </section>
      <section className="container mx-auto max-w-4xl px-4 py-16" aria-labelledby="plans-title">
        <h2 id="plans-title" className="font-heading text-3xl font-bold">Comece grátis. Vá além quando quiser.</h2>
        <p className="mt-4 text-muted-foreground">Sem obrigação de assinar para organizar o que você assiste.</p>
        <div className="mt-8 overflow-hidden rounded-xl border border-border">
          <table className="w-full text-left text-xs sm:text-sm"><caption className="sr-only">Comparativo Grátis e Gavetta+</caption><thead className="bg-muted/50"><tr><th scope="col" className="p-3">Sua experiência</th><th scope="col" className="p-3">Grátis</th><th scope="col" className="p-3 text-accent">Gavetta+</th></tr></thead><tbody>{PLAN_COMPARISON.map(row => <tr key={row.label} className="border-t border-border"><th scope="row" className="p-3 font-normal">{row.label}</th><td className="p-3 text-muted-foreground">{row.free === "—" ? <span aria-label="Não incluído">—</span> : row.free}</td><td className="p-3 font-medium">{row.plus}</td></tr>)}</tbody></table>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Card className="border-accent/50 bg-accent/5 p-6"><p className="text-xs font-semibold text-accent">ANUAL · ECONOMIZE 37% EM RELAÇÃO AO MENSAL</p><p className="mt-3 text-3xl font-bold">R$ 59,90<span className="text-sm font-normal">/ano</span></p><p className="mt-2 text-sm text-muted-foreground">Aproximadamente R$ 4,99/mês. Cobrança única de R$ 59,90 por ano, não parcelada.</p></Card>
          <Card className="p-6"><p className="text-xs font-semibold">MENSAL</p><p className="mt-3 text-3xl font-bold">R$ 7,90<span className="text-sm font-normal">/mês</span></p><p className="mt-2 text-sm text-muted-foreground">Cobrança recorrente mensal. Os mesmos benefícios, mês a mês.</p></Card>
        </div>
        <p className="mt-5 text-sm text-muted-foreground">Cancele quando quiser; mantenha o acesso até o fim do período pago. Reembolso integral em até 7 dias do primeiro pagamento. Cartão e Pix Automático mensal são recorrentes; o Pix anual é renovado com uma nova cobrança.</p>
        <div className="mt-6"><Actions location="plans" /></div>
      </section>
      <section className="border-y border-border/40 bg-card/30 py-16" aria-labelledby="testimonials-title">
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto max-w-2xl text-center">
            <h2 id="testimonials-title" className="font-heading text-3xl font-bold">Quem usa, não larga.</h2>
            <p className="mt-4 text-muted-foreground">Cinéfilos de todo o Brasil já fizeram do Gavetta sua casa.</p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.map(item => (
              <Card key={item.author} className="border-border/50 bg-background/50 p-6">
                <div className="flex gap-0.5 text-accent" aria-label="5 de 5 estrelas">
                  {Array.from({ length: 5 }).map((_, index) => <Star key={index} className="h-4 w-4 fill-current" aria-hidden="true" />)}
                </div>
                <blockquote className="mt-4 text-sm leading-relaxed text-foreground/90">“{item.quote}”</blockquote>
                <div className="mt-4 border-t border-border/50 pt-4">
                  <div className="text-sm font-semibold">{item.author}</div>
                  <div className="text-xs text-muted-foreground">{item.role}</div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>
      <section className="border-y border-border/40 bg-card/30 py-16" aria-labelledby="faq-title"><div className="container mx-auto max-w-3xl px-4"><h2 id="faq-title" className="font-heading text-3xl font-bold">Antes da próxima sessão, tire suas dúvidas.</h2><Accordion type="single" collapsible className="mt-8">{faqs.map((item, index) => <AccordionItem key={item.q} value={`faq-${index}`}><AccordionTrigger className="text-left">{item.q}</AccordionTrigger><AccordionContent className="text-muted-foreground">{item.a}</AccordionContent></AccordionItem>)}</Accordion></div></section>
      <section className="container mx-auto max-w-3xl px-4 py-20 text-center"><h2 className="font-heading text-3xl font-bold sm:text-5xl">Sua próxima sessão começa na sua gavetta.</h2><p className="mt-5 text-lg text-muted-foreground">Um lugar para o que você quer ver, o que está vendo e tudo o que merece ser lembrado.</p><div className="mt-8 flex justify-center"><Actions location="final" /></div><p className="mt-5 flex items-center justify-center gap-2 text-xs text-muted-foreground"><CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Conta gratuita, sem cartão. Gavetta+ opcional.</p></section>
    </main>
    <footer className="border-t border-border px-4 py-8"><div className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-5 text-xs text-muted-foreground"><span>© {new Date().getFullYear()} Gavetta · Feito no Brasil</span><nav aria-label="Informações legais" className="flex flex-wrap gap-5"><Link to="/gavetta-plus">Gavetta+</Link><Link to="/termos-gavetta-plus">Termos do Gavetta+</Link><Link to="/politica-de-privacidade">Privacidade</Link></nav></div></footer>
  </div>;
}
