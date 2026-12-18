# Roadmap
- [x] Finalizar selos do Gavetta+, três temas persistentes exclusivos e espaços de anúncios invisíveis; dez testes aprovados, persistência das três paletas e selos no Perfil/Perfil Público verificados, bloqueio de tema grátis e consulta sem pagamentos confirmados. Cortesia temporária removida e tema original restaurado.
- [x] Deixar a edição de campanhas salvas evidente: botão Editar e Excluir dentro da linha, nome clicável e atalho "Ver e editar campanhas" no Desempenho; edição e gravação verificadas no preview autenticado

- [x] Ampliar as opções de resultado mensurado com leads, cadastros, engajamento e outros, separados das sugestões do objetivo; lista verificada no preview autenticado, com três testes aprovados

- [x] Transformar registros de marketing em campanhas com período, objetivo, resultados identificados, observações e métricas opcionais; criação, edição, leitura após recarregar, CPA, CTR, simulador e exclusão verificados no preview autenticado, com 15 testes de regras aprovados.

- [x] Adicionar área de marketing com registros por canal, indicadores, evolução e simulação de orçamento inspirada em MMM; gravação, edição, exclusão e simulação verificadas no preview autenticado, com sete testes de cálculo aprovados

- [x] Limitar o onboarding ao primeiro acesso e aos recursos essenciais
- [x] Reduzir a seleção inicial para cinco títulos
- [x] Criar recuperação de senha por email com definição de nova senha
- [x] Destacar e agilizar o acesso pelo Google
- [x] Salvar as gavettas e a ordem dos títulos no perfil do usuário
- [x] Unificar o acesso por Google e senha no mesmo perfil com Gavettas
- [x] Mostrar “Mover para Assistido” apenas no último episódio real da temporada
- [x] Colocar a escolha obrigatória de avatar antes do onboarding e melhorar a orientação de senha
- [x] Acelerar o botão “Quero ver” no onboarding sem perder a gravação
- [x] Colocar novos filmes e séries no topo das Gavettas sem alterar a ordem existente
- [x] Corrigir IDs antigos de demonstração que causam erro ao abrir títulos
- [x] Remover a nota média do Perfil e reaproveitar a avaliação de episódios em séries concluídas
- [x] Mostrar a nota selecionada ao passar o mouse pelas estrelas
- [x] Permitir curtidas e comentários nas atividades dos amigos, com notificação ao autor
- [x] Entregar caixa de entrada e histórico de notificações com pendências e destinos precisos
- [x] Adicionar preferências sociais e geração confiável de avisos vinculados aos eventos
- [ ] Acompanhar a primeira execução completa da verificação paginada do catálogo
- [x] Criar duas contas temporárias e validar entrega de atividade e atualização do sino entre elas

Validação: 131 testes de interface/lógica e 18 testes do verificador passaram; preview abriu 30 avisos, carregou 60 e salvou/restaurou preferências sem erros. Duas contas temporárias confirmaram curtida e comentário entregues ao autor, sino de 0 para 1 sem recarregar, limpeza ao abrir e comentário no destino correto. Contas e ferramenta temporária removidas. Catálogo mantém quatro verificações por dia, com continuação limitada aos lotes pendentes, sem checagens permanentes a cada cinco minutos; execução completa aguarda o processamento agendado.

## Meus streamings
- [x] Salvar serviços escolhidos e exibir seleção grátis com logos nas preferências.
- [x] Adicionar filtro premium na busca e gavettas, e crédito JustWatch.
- [x] Processar chegadas diárias em lotes com cache, lease e avisos agrupados, reutilizando o agendamento existente.
- [x] Validar seleção persistente, filtros e destinos no celular; oito verificações isoladas de acesso/agrupamento e 36 testes aprovados. Contas e função temporárias removidas; chegada real futura depende de mudança no catálogo TMDB.

## Gestão da assinatura
- [x] Página /conta/assinatura, links no Perfil/Gavetta+ e aviso de pagamento recusado.
- [x] Cancelamento com motivo, reembolso server-side de 7 dias e reativação com preço/plano preservados; ações implantadas e testes de chamadas aprovados.
- [x] Pix anual de renovação com referência por período, aviso individual, email e reconciliação diária; sem criar cobranças para testar.
- [x] Cancelamento obrigatório preparado antes de futura exclusão de conta (não há exclusão de conta no app).
- [x] Infraestrutura gerenciada de notify.gavetta.com.br e auth-email-hook implantados, emails de conta em português e renovação individual preparada.
- [x] 38 testes aprovados; página autenticada sem assinatura verificada no celular e desktop sem erros ou transbordamento.
- [ ] Entrega real dos emails: aguarda verificação DNS de notify.gavetta.com.br.
- [ ] Pagamento/cancelamento/reembolso/renovação de ponta a ponta: aguarda compra de teste pelo usuário e chave Pix cadastrada no Asaas Sandbox; Pix Automático depende da habilitação na conta.

## Preparação do lançamento Gavetta+
- [x] Criar páginas legais e revisar privacidade, identificando Suporte Técnico Gavetta; verificadas no celular e computador.
- [ ] Completar contato legal: canal de contato aguarda informação do usuário.
- [x] Testar regras SQL premium, webhook e cota de importação: 93 testes aprovados.
- [x] Revisar permissões de cobrança e remover dados sensíveis dos novos registros; permissões confirmadas no banco.
- [x] Entregar checklist de produção, incluindo riscos de checkout e confirmação ainda a corrigir.
- [ ] Após confirmação do usuário: trocar Sandbox por produção, registrar o webhook e publicar a experiência já liberada na prévia.

## Descoberta Gavetta+
- [x] Reservar Gavetta Mágica para membros no rollout Gavetta+, com experiência completa liberada apenas na prévia até a publicação.
- [x] Gavettas especiais com 83 cotados ao Oscar 2027 e cópia integral para gavetta pessoal.
- [x] Validar acesso premium e cópia atômica sem duplicação com SQL isolado; preview verificou bloqueio, coleção real e Gavetta Mágica usando assinatura simulada. Não foi criada cópia na conta real.

## Comunicação e conversão Gavetta+
- [x] Preparar landing com benefícios, comparativo, planos e FAQ sob o rollout administrativo, sem divulgação pública.
- [x] Atualizar mensagens contextuais de assinatura, perfil, cadastro, importação e descoberta.
- [x] Liberar toda a nova comunicação na prévia e manter os três depoimentos provisórios, sem publicar nem alterar a cobrança Sandbox; landing e cadastro verificados no navegador e 14 testes aprovados. A criação da conta temporária foi recusada pelo banco, então a parte autenticada não foi aberta visualmente.
- [ ] Substituir os depoimentos provisórios pelos relatos reais quando o usuário enviar as alterações.

## Gavettas personalizadas e anúncio Gavetta+
- [x] Restringir novas gavettas personalizadas ao Gavetta+ por RLS, preservando as já existentes, e alinhar botão, comparativo, landing e onboarding.
- [x] Preparar a campanha de apresentação do Gavetta+ com CTA e UTM para uma ferramenta de e-mail marketing; nenhum envio realizado pelos e-mails automáticos do app.
- Validação: 48 testes aprovados, política de criação confirmada no banco e navegador verificado com assinatura real e acesso grátis simulado; criação aberta e fechada sem salvar, oferta e landing sem erros.
