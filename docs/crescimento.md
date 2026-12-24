# Plano de crescimento do Gavetta: 50 assinantes até o Oscar 2027

Criado em 24/12/2026. Revisado toda segunda pelo agente semanal; as decisões são do dono do produto.

## Meta e recursos

- **Meta:** 50 assinantes pagos do Gavetta+ até a cerimônia do Oscar 2027, em março (data a confirmar).
- **Mídia paga:** R$ 200 por mês.
- **Tempo do dono:** 4 horas por semana.
- **Créditos do Lovable:** só com aprovação, item a item.

## Linha de base (24/12/2026, últimos 30 dias)

| Etapa | Número |
|---|---|
| Visitantes (Lovable Analytics) | 406, 67% no celular |
| Origens | direto 266 · Instagram 93 · Facebook 22 · Google 12 |
| Cadastros | 10 (2,5% dos visitantes) |
| Guardaram 5 títulos na 1ª semana | 6 de 10 |
| Já viram a tela do Gavetta+ (desde sempre) | 4 pessoas |
| Iniciaram pagamento (desde sempre) | 0 |
| Assinantes | 0 |
| Base total | 98 contas, 30 já ativadas alguma vez, 11 ativas no mês |

## A conta honesta

50 assinantes, com 5% a 10% das pessoas ativas pagando, exigem de 500 a 1.000 pessoas ativas. Hoje entram cerca de 6 por mês. Só com anúncios não fecha: R$ 600 em três meses compram entre 100 e 200 cadastros.

A meta depende de três alavancas, nesta ordem:
1. **Converter quem já gosta do Gavetta:** os 30 que já se ativaram e o círculo do dono. Venda direta, com conversa.
2. **Temporada do Oscar como motor de compartilhamento:** bolão com amigos, palpites em story e "quantos você acertou". Cada participante traz outros.
3. **Mídia paga só para impulsionar o que já funcionou** no orgânico, nunca para "descobrir".

Se no fim de janeiro estivermos abaixo de 10 assinantes, a meta é revista.

## Marcos

| Data | Assinantes | Sinal de que está funcionando |
|---|---|---|
| 31/jan | 10 | pagamento testado de ponta a ponta; 1º story de bolão com mais de 20 compartilhamentos |
| 28/fev | 30 | cadastros/visitantes acima de 6%; 50 pessoas no bolão |
| Cerimônia | 50 | |

## Funil medido (GA4 + banco)

`page_view` → `sign_up` → `add_title` → `activation_5_titles` (métrica principal) → `paywall_view` → `checkout_start` → `checkout_success`. Mais `story_share`.
- Os links copiados dos stories levam `utm_source=instagram&utm_medium=story&utm_campaign=story_titulo`.
- O cadastro pelo Google ainda não envia `sign_up`; o banco cobre essa contagem.

## Calendário

- **Até 5/jan: preparar**
  - Comprar uma assinatura de verdade para testar o pagamento de ponta a ponta. Nunca foi testado.
  - Decidir a oferta de fundador.
  - Gravar os 3 primeiros conteúdos.
- **Janeiro: aquecer**
  - Retrospectiva 2026 em story.
  - Conversa direta com os 30 ativados, com a oferta de fundador.
  - "Seus palpites para o Oscar" antes do anúncio dos indicados.
- **Anúncio dos indicados (fim de janeiro)**
  - Bolão aberto no "Meu Oscar 2027".
  - Story "meu palpite".
  - 1º impulsionamento pago do post que mais performou.
- **Fevereiro: bolão**
  - Lembretes semanais.
  - Comparar palpites com amigos.
  - Desafio "assistir todos os indicados" (a coleção já existe).
- **Semana da cerimônia**
  - Impulsionamento.
  - Na noite, "quantos você acertou?" em story.

## Orçamento de mídia (R$ 200 por mês)

- **Janeiro:** R$ 100 no anúncio dos indicados, R$ 100 de reserva.
- **Fevereiro:** R$ 200, em testes de R$ 50 por criativo.
- **Março:** R$ 200 na semana da cerimônia.

Regras:
- Impulsionar só posts que já foram bem no orgânico.
- Pausar se o custo por pessoa ativada (5 títulos) passar de R$ 15.

## As 4 horas da semana

| Tempo | O quê |
|---|---|
| 30 min (segunda) | ler o relatório do agente e aprovar ou recusar os pedidos |
| 2 h | gravar e postar 2 conteúdos (roteiros do agente) |
| 1 h | conversas diretas: ativados, amigos, grupos de cinema |
| 30 min | responder comentários e mensagens |

## Regras do agente

- Lê o banco (só leitura) e o Lovable Analytics.
- Escreve o relatório e propõe no máximo 3 ações por semana, cada uma com custo e tempo.
- **Nunca gasta** créditos do Lovable nem dinheiro, nunca publica nada e nunca muda o que é grátis ou pago sem o "sim" do dono.
- Não expõe dados pessoais no relatório: só números agregados.

## Decisões em aberto (do dono)

1. **Oferta de fundador: APROVADA em 24/12/2026.** Os 50 primeiros assinantes pagam R$ 39,90 no 1º ano do plano anual; a renovação é R$ 59,90/ano. Mensal sem mudança (R$ 7,90).
   - O servidor decide o preço (`billing-checkout`): conta quem já pagou (`first_paid_at`) e aplica R$ 39,90 enquanto houver vaga. A tela mostra "Restam N de 50 vagas".
   - No cartão, o 1º ano é uma cobrança avulsa (como o Pix anual), para o Asaas não repetir R$ 39,90 no 2º ano; a renovação sai por Pix a R$ 59,90 (`renewsByPix`). Se a pessoa reativar no cartão, vira assinatura recorrente a R$ 59,90.
   - A vaga só conta quando o pagamento confirma. Duas pessoas no checkout ao mesmo tempo com 1 vaga restante podem ambas pagar R$ 39,90 (limite flexível, aceito).
2. **Teste grátis de 7 dias:** exige mudança no pagamento.
3. **Quem testa a compra real** e quando.
