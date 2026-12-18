/** Shared benefit-led copy; consumers retain their existing rollout/entitlement gates. */
export const PREMIUM_BENEFITS = [
  { feature: "magic_drawer", title: "Gavetta Mágica", description: "Menos indecisão. Mais filmes e séries com a sua cara.", detail: "Sua ferramenta de IA sugere filmes e séries a partir das suas avaliações. Avalie pelo menos 10 títulos em Assistidos para começar." },
  { feature: "curated_drawers", title: "Gavettas especiais", description: "Uma seleção pronta para virar sua próxima maratona.", detail: "Explore coleções escolhidas pelo Gavetta e copie a gavetta inteira para a sua conta, como os cotados ao Oscar 2027 — não são indicações oficiais." },
  { feature: "custom_drawers", title: "Gavettas personalizadas", description: "Seu cinema cabe em quantas gavettas você quiser.", detail: "Crie novas gavettas para temas, maratonas ou qualquer momento. No plano grátis, Para Assistir, Assistindo e Assistidos continuam disponíveis." },
  { feature: "stats", title: "Estatísticas e retrospectiva", description: "Veja a história do seu ano em filmes e séries.", detail: "Explore suas notas, gêneros e maratonas. Compartilhe sua retrospectiva nos Stories." },
  { feature: "streaming_alerts", title: "Alertas dos seus streamings", description: "Sua próxima sessão, no streaming que você já tem.", detail: "Receba um aviso quando um título de Para Assistir chegar a um dos seus serviços selecionados." },
  { feature: "import", title: "Importação por IA", description: "Transforme links em próximas sessões.", detail: "Importe títulos sem o limite mensal de 5 importações do plano grátis. A transcrição de podcasts também faz parte do Gavetta+." },
  { feature: "themes", title: "Seu Gavetta, do seu jeito", description: "Mais personalidade para sua vida cinéfila.", detail: "Escolha paletas exclusivas, use o selo Gavetta+ e aproveite uma experiência sem anúncios." },
] as const;

export function getPremiumCopy(feature: string) {
  if (feature === "import_podcast") return { title: "Do podcast para a sua gavetta", description: "Deixe a IA ouvir o episódio e encontrar os títulos com o Gavetta+. Colar a legenda continua sendo uma alternativa." };
  const benefit = PREMIUM_BENEFITS.find(item => item.feature === feature);
  return benefit ? { title: benefit.title, description: `${benefit.description} Conheça esse benefício do Gavetta+.` } : { title: "Mais do seu cinema com o Gavetta+", description: "Descubra os benefícios que ampliam sua experiência. O essencial continua grátis." };
}

export const PLAN_COMPARISON = [
  { label: "Três gavettas padrão, avaliações, episódios e amigos", free: "Incluído", plus: "Incluído" },
  { label: "Criar novas gavettas personalizadas", free: "—", plus: "Incluído" },
  { label: "Resumo de estatísticas do ano atual", free: "Incluído", plus: "Incluído" },
  { label: "Escolher seus streamings", free: "Incluído", plus: "Incluído" },
  { label: "Gavetta Mágica e gavettas especiais", free: "—", plus: "Incluído" },
  { label: "Estatísticas completas e retrospectiva", free: "—", plus: "Incluído" },
  { label: "Alertas e filtro dos seus streamings", free: "—", plus: "Incluído" },
  { label: "Importações por IA", free: "5 por mês", plus: "Sem limite mensal" },
  { label: "Transcrição de podcasts", free: "—", plus: "Incluído" },
  { label: "Temas exclusivos, selo e sem anúncios", free: "—", plus: "Incluído" },
];
