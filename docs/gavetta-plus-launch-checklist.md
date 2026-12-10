# Checklist de produção — Gavetta+

## Preparado
- Termos públicos em /termos-gavetta-plus e política em /politica-de-privacidade, com preços, modalidades de renovação, cancelamento, reembolso e tratamento de pagamentos pelo Asaas.
- Responsável informado: Suporte Técnico Gavetta; falta informar canal de contato.
- 93 testes aprovados: estados de is_premium, limite exato de carência, cortesias, proteção da RPC de estatísticas, idempotência/token do webhook, cota e permissões, cancelamento, reembolso e preços.
- Permissões INSERT/UPDATE/DELETE de subscriptions, billing_events e premium_grants revogadas para anon e authenticated; administração de cortesias continua pelas RPCs protegidas.
- Novos payloads do webhook armazenam somente campos operacionais; respostas integrais do Asaas e consultas contendo CPF não são impressas em logs.
- Consumo de importação agora é reservado atomicamente com bloqueio por usuário antes da IA.
- Páginas legais verificadas em 390 e 883 pixels, sem erros de execução ou transbordamento.
- Conexão ativa confirmada como Sandbox; lançamento global continua desligado.

## Antes de liberar
- [ ] Informar canal de contato do Suporte Técnico Gavetta e revisar identificação jurídica do fornecedor e textos com orientação jurídica.
- [ ] Revisar necessidade de consentimento e retenção de Google Analytics e ChatGPT Ads conforme o público atendido; não há integração de consentimento atualmente.
- [ ] Verificar DNS e entrega real de e-mails de notify.gavetta.com.br, inclusive renovação.
- [ ] Confirmar conta Asaas de produção aprovada, chave Pix registrada e Pix Automático habilitado; não prometer modalidade indisponível.
- [ ] Fazer compra no Sandbox pelo usuário e validar pagamento → liberação → atualização da tela → aviso → painel, além de cancelamento, reembolso e renovação. Não foi criada cobrança pelo agente.
- [ ] Concluir análise aprofundada de segurança. Foi iniciada sobre a última versão salva; as alterações desta preparação ainda precisam entrar na revisão posterior.
- [ ] Revisar criação inicial de checkout contra timeout/repetição: o checkout atual pode criar uma segunda cobrança/assinatura ao tentar novamente, ao contrário das ações de gerenciamento que já reutilizam referências.
- [ ] Unificar confirmação de pagamento entre webhook e reconciliação, validando propriedade/identificadores e valor de cobranças avulsas; o webhook atual ainda tem fallback por cliente e só verifica valor de renovação anual. Isso merece correção antes de dinheiro real.
- [ ] Auditar registros históricos e política de retenção: sanitização vale para novos eventos; não foi executada limpeza destrutiva dos eventos antigos.
- [ ] Revisar lotes e monitoramento da reconciliação para volume de produção, inclusive erros/replay de eventos e carência de past_due.

## Somente após confirmação explícita
- [ ] Desvincular a conexão Sandbox e vincular a conexão de produção pelo fluxo seguro.
- [ ] Confirmar ambiente da nova conexão antes de qualquer chamada de cobrança.
- [ ] Registrar/atualizar apenas o webhook desta aplicação em produção usando o token protegido; não expor token e não alterar webhooks de outras aplicações.
- [ ] Separar/registar os IDs de teste antes da troca: não enviar IDs de clientes/assinaturas Sandbox para produção.
- [ ] Sincronizar flag pública do front-end, regra de importação do servidor e streaming_alerts_eligible; revisar /import que hoje é restrito a administradores.
- [ ] Publicar o aplicativo com as páginas legais e a oferta atualizadas.
- [ ] Usuário realizar primeira compra real de baixo valor e validar cancelamento/reembolso; acompanhar eventos, reconciliação e e-mails.

A revisão básica não encontrou alertas, mas isso não substitui revisão aprofundada nem comprova conformidade legal.
