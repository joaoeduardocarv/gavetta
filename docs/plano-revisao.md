# Plano de revisão do Gavetta (a partir de 22/12/2026)

Mesmo processo da auditoria e das Fases 1 a 3: **ler e entender → relatório de achados → correções em PRs pequenos → testes → aplicar no app**.
Com o aceite deste plano, cada dia pode ser executado sem novo briefing. Basta dizer "começa o Dia N" (ou só "segue").

## Regras de todos os dias (valem sem precisar repetir)

1. Nunca commit direto na `main`: uma branch por dia, PR e merge.
2. Primeiro ler e entender, depois alterar. Cada dia começa com um relatório curto de achados (crítico / importante / melhoria).
3. Mudança de comportamento visível ou de regra de negócio (grátis × Gavetta+) só entra se estiver listada e justificada no PR. Se não estiver pré-aprovada aqui, eu pergunto antes.
4. Banco: só migrations novas, idempotentes e reversíveis. Nunca editar migration aplicada.
5. Nenhum segredo em código, log ou commit.
6. Textos em português do Brasil, com a voz da marca Gavetta.
7. Lint, typecheck, testes e build passando antes de cada merge.
8. **Mobile first, sem cortes:** toda tela alterada é conferida por captura em 360, 390 e 430 px de largura (e no desktop). Nenhum elemento pode ficar cortado, escondido ou fora da tela no celular.
9. LGPD: dados reais de usuários. Mínimo de dados, nada pessoal em logs.

## Créditos do Lovable acabaram: como trabalhar até voltarem

- **Só código (front-end):** PR, merge e você clica em Publish. Não gasta crédito.
- **Mudança de banco (migration):** o PR fica pronto e testado, mas **não entra na `main`** até os créditos voltarem. Assim o app publicado nunca depende de um banco que ainda não mudou.
  Quando os créditos voltarem, faço o merge dos PRs em fila e peço **uma única aplicação** ao Lovable (cerca de 0,6 crédito no total, não por PR).
- **Funções do servidor (edge functions):** no Dia 1 eu confirmo se o deploy delas exige o agente do Lovable. Se exigir, entram no mesmo lote.

## Ordem por prioridade

A ordem segue o risco: primeiro dinheiro e segurança, depois a confiança do usuário, depois a primeira impressão, depois o uso do dia a dia e por fim a descoberta e o compartilhamento.

### Dia 1: Importar de podcast ou YouTube (custo de IA e segurança). **Urgente**

**Achado já confirmado:** a tela `/import` é só do admin, mas as funções `extract-titles` e `transcribe-episode` não aplicam limite para quem não é admin. No servidor, `GAVETTA_PLUS_ENABLED = false` (`supabase/functions/_shared/importQuota.ts`); no app está `true`. Qualquer usuário logado que chame a função direto pode importar sem limite, inclusive transcrever podcasts (o mais caro).

**Recomendação: manter a feature, com trava de custo em camadas.** Já fica pré-aprovado com o aceite:

1. **Correção imediata:** as funções passam a recusar quem não é admin enquanto a feature não for lançada. Isso fecha o buraco sem mudar nada para quem usa o app.
2. **Lançamento (quando você quiser ligar):**
   - **Grátis:** 3 importações por mês, só de YouTube ou texto (legenda, que custa pouco).
   - **Gavetta+:** 30 importações de YouTube ou texto por mês, mais 4 episódios de podcast transcritos por mês, cada um com no máximo 2 h de áudio.
   - **Cache por link:** se alguém já importou aquele vídeo ou episódio, o próximo usuário recebe o resultado pronto, sem gastar IA nem cota.
   - **Teto global diário de gasto** (disjuntor): ao chegar nele, a importação pausa para todos e mostra "volte amanhã". Mais um botão de desligar no admin.
   - **Limite por minuto** por usuário, contra abuso e robôs.
   - O usuário **sempre revisa a lista** antes de adicionar às gavettas. A IA nunca adiciona sozinha.
3. **Qualidade:** cada título sugerido mostra o trecho em que foi citado, e só entra se for encontrado no TMDB com ano compatível.
4. Painel no admin: gasto do mês, importações por dia e títulos rejeitados.

Os números (3 / 30 / 4 / 2 h) são minha proposta. Se quiser outros, diga no aceite.

### Dia 2: Avisos e notificações (fidelidade, acerto e velocidade). **Prioridade alta**

- Inventário dos 16 tipos de aviso: o que dispara cada um, quem recebe e qual texto aparece.
- Um teste automático por tipo, cobrindo: a pessoa certa, o conteúdo certo, o texto certo, sem duplicar, respeitando bloqueios e as preferências em Configurações.
- Avisos de novo episódio ou temporada (`check-content-updates`):
  - conferir com dados reais do TMDB: data no fuso de Brasília, episódio já lançado de fato, nada de "estreou" antes da hora;
  - quantos minutos ou horas o aviso leva para chegar;
  - o que acontece se o TMDB falhar no meio.
- Velocidade: contador de não lidos e lista atualizando em tempo real (sem precisar recarregar).
- Toque no aviso leva exatamente à tela certa.

### Dia 3: Criação de conta e onboarding (facilidade, segurança, UX, marca)

- Cadastro e login (e-mail ou @usuário): regras do @, senha, mensagens de erro claras.
- E-mails (confirmação, senha, boas-vindas): chegam? Estão com a marca Gavetta? Funcionam em Gmail e Outlook?
- Foto de perfil: tamanho e formato aceitos, corte, armazenamento seguro.
- Onboarding: quantos passos, o que dá para pular, primeira gavetta pronta em menos de 1 minuto.
- Segurança: limite de tentativas, contas órfãs, e as funções de teste `signup-debug`, `signup-load-test` e `signup-trigger-test` (confirmar que não ficam abertas em produção).

### Dia 4: Amizades

- Ciclo do pedido: enviar, aceitar, recusar, cancelar, desfazer amizade, bloquear. Cada estado precisa ser coerente dos dois lados.
- O que um amigo vê de mim e o que um não-amigo vê (privacidade). Bate com o que a tela promete?
- Bloqueio esconde tudo nos dois sentidos (feed, busca, bolão, avisos).
- Sugestões de amigos, se houver, e casos-limite (pedido duplicado, pedido para quem já me bloqueou).

### Dia 5: Episódios e sistema de notas

- Marcar episódio, temporada inteira e série inteira, e desmarcar. Coerência entre episódio, temporada e status da série.
- Episódios novos depois de "terminei a série" (volta para "assistindo"?).
- Notas: escala, meia estrela, nota de episódio × nota da série, médias, como aparece para os amigos.
- Desempenho em séries longas (muitas temporadas) no celular.

### Dia 6: "Em Alta" e algoritmo da Gavetta Mágica

- Em Alta: de onde vêm os dados, a cada quanto tempo atualiza, cache, custo de chamadas ao TMDB e respeito ao "meu streaming".
- Gavetta Mágica: como escolhe, se repete demais, se considera o que eu já vi ou avaliei, diversidade e uma explicação curta de "por que isso apareceu".
- Proposta de melhorias medidas (antes e depois), sem trocar regra de grátis × Gavetta+ sem aprovação.

### Dia 7: Exportar para stories do Instagram

- Imagem 1080×1920 nítida, fontes e pôsteres carregando sempre (sem quadro em branco), marca Gavetta.
- No celular: botão "Compartilhar" abre direto o menu do sistema com a imagem (Instagram incluso). Plano B: baixar a imagem.
- Testar em iPhone (Safari) e Android (Chrome) por emulação.

### Dia 8 (e continua se precisar): Redesign mobile first

- Varredura de **todas** as telas em 360, 390 e 430 px, com capturas antes e depois.
- Corrigir cortes, rolagem lateral, textos que somem, diálogos que passam da tela (no celular viram gaveta de baixo para cima), botões pequenos demais para o dedo e teclado cobrindo campos.
- A regra 8 já vale desde o Dia 1, então este dia cobre as telas que sobraram e a consistência geral.

## O que eu entrego a cada dia

1. Relatório de achados, com gravidade.
2. PRs pequenos e temáticos, com testes.
3. Capturas no celular das telas alteradas.
4. Lista do que ficou esperando banco ou créditos.
5. O que você precisa fazer (normalmente só clicar em Publish).

## O que fica pré-aprovado com o aceite

- Correções de bugs, segurança, desempenho, textos e layout mobile que não mudem regra de negócio.
- A trava imediata da importação (Dia 1, item 1) e a proposta de limites do Dia 1.

## O que eu ainda trago para você decidir

- Qualquer mudança de grátis × Gavetta+ fora do que está acima.
- Remover uma feature existente.
- Qualquer coisa que gaste créditos do Lovable ou dinheiro.
