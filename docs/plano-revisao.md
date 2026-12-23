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

### Dia 1: Remover a importação por link (decisão de 21/12/2026). **Urgente**

A feature sai do app por enquanto. A conversa sobre ela volta **no fim deste plano** (veja o anexo).

**Por que é urgente:**
- As funções `extract-titles` e `transcribe-episode` aceitam chamadas de qualquer usuário logado, sem limite, e gastam os créditos do Lovable.
- A página do Gavetta+ e as perguntas frequentes da página inicial anunciam "5 importações por IA por mês" (grátis), "Importação ilimitada" e "Transcrição de podcasts" (Gavetta+), mas nenhum usuário tem acesso. É benefício anunciado e não entregue.

**O que será feito:**
1. **Guardar antes de apagar:** criar a tag git `importacao-v0` apontando para o código atual, para a feature poder ser retomada sem reescrever do zero.
2. **Servidor:** `extract-titles` e `transcribe-episode` passam a responder "recurso desativado" sem chamar IA. O módulo `_shared/importCore.ts` e a cota saem do código. Confirmar se o deploy das funções acontece sozinho ou se entra no lote que espera créditos.
3. **App:**
   - a rota `/import` redireciona para o início;
   - saem a tela de importação, a fila de importação, o `importFromLink` e os textos de "Importação por IA" e "Do podcast para a sua gavetta";
   - sai o comentário da Busca e o rótulo no admin.
4. **Textos públicos:** retirar a importação e a transcrição de podcasts da tabela e do FAQ do Gavetta+ e do FAQ da página inicial. Conferir também a landing, o `llms.txt`, os e-mails e as campanhas.
5. **Banco:** nada muda. As tabelas `import_usage` e `import_jobs` ficam como estão (estão vazias) e não gastam crédito. A limpeza delas fica para a conversa final.
6. **Assinantes:** contar, só lendo o banco, quantos assinantes ativos existem. Se houver algum, aviso você antes de publicar, porque a lista de benefícios muda.
7. Testes atualizados, lint, typecheck, build e capturas no celular das telas Gavetta+ e da página inicial.

Como o Dia 1 ficou menor, se sobrar tempo eu já começo o Dia 2 no mesmo dia.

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

### Depois do Dia 8: retomar a conversa sobre a importação

Com o resto do plano concluído, retomamos a decisão: lançar (e como) ou abandonar de vez. Ponto de partida: o anexo abaixo e a tag `importacao-v0`.

## O que eu entrego a cada dia

1. Relatório de achados, com gravidade.
2. PRs pequenos e temáticos, com testes.
3. Capturas no celular das telas alteradas.
4. Lista do que ficou esperando banco ou créditos.
5. O que você precisa fazer (normalmente só clicar em Publish).

## O que fica pré-aprovado com o aceite

- Correções de bugs, segurança, desempenho, textos e layout mobile que não mudem regra de negócio.
- A remoção completa da importação por link (Dia 1), incluindo tirar dos textos do Gavetta+ e da página inicial.

## O que eu ainda trago para você decidir

- Qualquer mudança de grátis × Gavetta+ fora do que está acima.
- Remover uma feature existente.
- Qualquer coisa que gaste créditos do Lovable ou dinheiro.

## Anexo: análise da importação (21/12/2026), para retomar no fim

Nada disto está aprovado. Fica registrado só para a conversa final.

**Achado já confirmado:** a tela `/import` é só do admin, mas as funções `extract-titles` e `transcribe-episode` não aplicam limite para quem não é admin. No servidor, `GAVETTA_PLUS_ENABLED = false` (`supabase/functions/_shared/importQuota.ts`); no app está `true`. Qualquer usuário logado que chame a função direto pode importar sem limite. Em produção ainda não houve nenhum uso (`import_usage` vazio).

**Quem paga a IA hoje:** a chave `LOVABLE_API_KEY` usa o gateway de IA do Lovable, que **desconta dos mesmos créditos do workspace** usados para editar o app. Por isso:
- sem créditos, a importação falha para todo mundo;
- muito uso por parte dos usuários consumiria os créditos de desenvolvimento.

**Limites técnicos encontrados:**
- **YouTube:** buscar legenda a partir de servidor na nuvem costuma ser bloqueado pelo YouTube. Hoje, na prática, sobram o título e a descrição do vídeo.
- **Spotify:** não entrega o áudio. O código acha o mesmo podcast no feed público da Apple, o que funciona para a maioria, mas não para exclusivos do Spotify.
- **TikTok e Reels:** só a legenda do post; o vídeo em si não é analisado.
- **"Compartilhar" do celular:**
  - Android: o Gavetta pode aparecer no menu (Web Share Target), mas só para quem instalou o app na tela inicial. Falta declarar isso no `manifest`; a tela já lê o link recebido.
  - iPhone: o Safari não permite isso para apps web. A saída é um **Atalho da Apple** ("Enviar ao Gavetta"), instalado uma vez por link, ou um app nativo (projeto grande, fora deste plano).

**Plano em fases:**

- **Fase A, no Dia 1, sem custo:**
  - funções restritas ao admin enquanto a feature não for lançada;
  - código pronto para usar uma **chave própria de IA** (Google AI Studio/Gemini), separada dos créditos do Lovable e com teto de gasto definido no painel do provedor.
- **Fase B, lançamento da v1 quando você quiser:**
  - **Fontes:** link ou texto de YouTube, TikTok, Reels e Spotify, mais o texto colado. Usa título, descrição e legenda; não transcreve áudio.
  - **Custo:** centavos por importação.
  - **Cache por link:** o segundo usuário que importar o mesmo link não gasta nada.
  - **Limites:** grátis 3 por mês; Gavetta+ 30 por mês; limite por minuto; teto global diário com pausa automática; botão de desligar no admin.
  - **Tela em cards**, no estilo da lista do onboarding:
    - pôster, ano e o trecho em que o título foi citado;
    - botões "Passar" e "Adicionar" (escolhe a gavetta);
    - no fim, "Adicionar todos que faltam".
  - **Entradas:**
    - campo com botão "Colar";
    - menu Compartilhar no Android (app instalado);
    - Atalho no iPhone;
    - card de convite em Gavettas › Explorar e na Busca.
- **Fase C, só se a Fase B tiver uso:** transcrição de podcast (Gavetta+, 4 episódios por mês de até 2 h). O modelo atual de transcrição tem desligamento anunciado, então a Fase C já usaria o substituto.
  - **Critério para seguir:** pelo menos 10% dos usuários ativos importando em 30 dias.

**Depende de você antes da Fase B:**
- criar a chave no Google AI Studio, com teto de gasto (eu passo o passo a passo);
- salvar a chave nos Secrets do Lovable Cloud, pelo painel, sem usar o chat.

## Status em 22/12/2026

**Dias 1 a 8: concluídos no código** (PRs #10 a #20, todos mesclados e publicados).

**Importação:** adiada por decisão sua em 22/12/2026, sem data. Base:
- 11 logins em 30 dias;
- 64 de 98 perfis com menos de 5 títulos;
- nenhum uso real da importação.

Quando retomar, a sugestão registrada é uma importação sem IA: colar uma lista ou enviar o CSV do Letterboxd. O código antigo está na tag `importacao-v0`.

**Esperando créditos do Lovable** (fazer nesta ordem):
1. Reimplantar as funções `extract-titles` e `transcribe-episode` (versão desligada do Dia 1) **antes de usar créditos para qualquer outra coisa**. Não há como confirmar daqui se a versão desligada já está no ar, e a antiga gastaria os créditos com chamadas de IA.
2. Reimplantar `check-content-updates`: as regras de avisos do Dia 2 ainda não estão no ar. Conferir se `rules_version` aparece nas respostas.
3. Aplicar o PR #15, que inclui o #13 (fechar o #13 depois). Migrations 0047 a 0050:
   - validação do @;
   - integridade das amizades;
   - bloqueio entre usuários;
   - `refresh-productions` semanal.

**Decisões suas em aberto:**
- contas com e-mail não confirmado (7) e 1 usuário de login sem perfil: apagar ou manter (LGPD);
- 10 perfis antigos sem @;
- limpeza das tabelas vazias `import_usage` e `import_jobs`, junto com a decisão final da importação.

**Atualização (22/12/2026, 14h UTC):** com 1,5 crédito, `extract-titles`, `transcribe-episode` e `check-content-updates` foram reimplantadas. O Lovable também alterou, sem ter sido pedido, 9 funções (commit `7196b51`): a importação de `corsHeaders` vinda da biblioteca virou uma definição local em cada arquivo (`authorization, x-client-info, apikey, content-type`). Isso é seguro com o `@supabase/supabase-js` fixado em 2.87.1.
- **Atenção ao atualizar essa biblioteca:** se ela passar a enviar cabeçalhos novos (`x-supabase-client-*`), é preciso incluí-los nessa lista. Senão, `awards`, `billing-checkout` e `login-by-handle` passam a recusar chamadas do navegador.
- **Itens 1 e 2 da lista acima:** feitos.
- **Item 3 (PR #15):** fica para quando entrarem os créditos diários.

**Atualização (23/12/2026):** PR #15 mesclado (o #13 foi fechado) e migrations 0047 a 0050 aplicadas em produção pela migration vazia 0051 do Lovable. A conferência no banco confirmou:
- `user_blocks` e as funções de bloqueio;
- os gatilhos de bloqueio;
- o índice de par único de amizade;
- o agendamento semanal `17 7 * * 0`.

As regras de avisos do Dia 2 estão no ar (`rules_version` `2026-12-22-dia2` nas respostas).

**Com isso, todas as pendências técnicas do plano estão concluídas.** Ficam só as decisões de LGPD, os perfis sem @ e o futuro da importação.
