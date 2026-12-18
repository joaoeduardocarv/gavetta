# Auditoria técnica — Gavetta

> **Status: em andamento.** Fase 1 concluída; correções de banco iniciadas.
> Branch: `audit/hardening`. Data: 18/12/2026.

## Como a análise foi feita

- Leitura do código (`src/`, `supabase/functions/`, `supabase/migrations/`, `drizzle/migrations/`).
- **Todas as 69 migrations do Supabase + 33 do Drizzle foram aplicadas, em ordem, num PostgreSQL 16 local** sobre um esqueleto mínimo do Supabase (`auth`, `storage`, `cron`, `net`, `vault`, papéis `anon`/`authenticated`/`service_role`). A lista de tabelas, políticas, gatilhos e funções abaixo vem do catálogo desse banco, não só da leitura dos arquivos.
- Os achados de banco foram **reproduzidos** nesse banco local, simulando usuários com `SET ROLE authenticated` e `auth.uid()`.
- **Limitação:** o banco de produção pode ter mudanças aplicadas fora do repositório. Os achados precisam ser confirmados no painel do Supabase (ver “Ação manual”).

## Linha de base (antes de qualquer mudança)

| Verificação | Resultado |
|---|---|
| `eslint .` | **falha**: 182 problemas (144 erros, 38 avisos). 122 são `no-explicit-any`; 50 estão em `supabase/functions` |
| `tsc --noEmit -p tsconfig.app.json` | passa (mas `strict: false`, `noImplicitAny: false`, `strictNullChecks: false`) |
| `vitest run` | **falha**: 285/286. Falha: `src/pages/ImportPage.test.tsx` espera o texto “Recurso do Gavetta+” |
| `vite build` | passa (aviso de chunk > 500 kB) |
| `npm audit` | 25 vulnerabilidades (2 críticas, 16 altas, 7 moderadas) **no `package-lock.json`** |
| Instalação | `npm ci` quebra (`package-lock.json` desatualizado, erro `edgesOut`). O lockfile real é o `bun.lock`, que aponta para um espelho privado do Lovable |

## Mapa do projeto

**Front-end** (React 18 + Vite + React Router 7 + React Query + shadcn/ui)
- Rotas (`src/App.tsx:102-127`): públicas (`/welcome`, `/auth`, `/forgot-password`, `/reset-password`, `/signup-help`, `/u/:username`, `/m/:tmdbId`, `/s/:tmdbId`, páginas legais); protegidas (`/`, `/my-drawers`, `/friends`, `/search`, `/trending`, `/profile`, `/stats`, `/conta/assinatura`, `/gavetta-plus`); só admin (`/import`, `/meu-oscar-2027`, `/admin/*`); `/admin/signup-debug` (protegida, com checagem de handle no cliente e no servidor).
- 25 páginas, ~60 componentes próprios, 21 hooks, 1 contexto (`DrawerContext`), 30 módulos em `src/lib`.
- Cliente Supabase único em `src/integrations/supabase/client.ts`; tipos gerados em `src/integrations/supabase/types.ts`.

**Variáveis de ambiente**
- Front: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (decodificada: papel `anon`; ok expor), `VITE_SUPABASE_PROJECT_ID`. O `.env` está versionado, mas só contém a anon key.
- Edge functions: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `LOVABLE_SEND_URL`, `ASAAS_*` (incl. `ASAAS_WEBHOOK_TOKEN`), chaves de TMDB, GNews e IA.

**Banco (schema `public`)**: 38 tabelas, **todas com RLS ativo**. 51 funções `SECURITY DEFINER`, **todas com `search_path` fixo**; nenhuma usa SQL dinâmico com entrada do usuário. Todos os RPCs `admin_*` checam `has_role(auth.uid(), 'admin')` e não podem ser executados por `anon`.
- Tabelas sensíveis: `premium_grants` (sem privilégio de tabela para `anon`/`authenticated`; política só para admin), `subscriptions` (cliente só lê as próprias), `billing_events`/`billing_reconcile_dispatch`/`user_attribution`/`episode_transcripts` (RLS sem políticas = só service role), `user_roles` (só leitura), `account_blocks`, `marketing_*`, `oscar_*` (só admin).
- Gatilhos de proteção: `prevent_friendship_party_change`, `prevent_shared_member_identity_change`, `validate_notification_insert`, `enforce_premium_theme`.
- Storage: 1 bucket, `avatars`, **público**, sem limite de tamanho nem de tipo; escrita restrita à pasta `<uid>/`.
- Cron: `daily-content-update-check` e `content-update-check-6h`.

**Edge functions** (21): `verify_jwt = false` em `auth-email-hook`, `billing-checkout`, `billing-reconcile`, `billing-webhook`, `check-content-updates`, `gnews`, `tmdb`, `preview-transactional-email` (todas com autenticação própria, exceto `tmdb` em ações públicas). `billing-webhook` valida o token em tempo constante e deduplica por `provider_event_id`.

## Achados preliminares

| # | Sev. | Onde | Descrição | Risco | Status |
|---|---|---|---|---|---|
| S1 | **Crítico** | `supabase/migrations/20260205190742_774e5d64-….sql:34` (política “Users can create friend requests”); tabela `friendships` sem gatilho de INSERT | O INSERT só exige `requester_id = auth.uid()`. O cliente pode enviar `status = 'accepted'` e virar “amigo aceito” de qualquer pessoa sem o consentimento dela. **Reproduzido**: o atacante passa a ler as gavetas, notas, episódios assistidos e o perfil privado da vítima, além de curtir e comentar | Vazamento de dados pessoais de qualquer usuário (LGPD) | corrigido em `drizzle/migrations/0033_lock_social_insert_status.sql` (aguarda aplicação no Supabase) |
| S2 | Alto | `supabase/functions/signup-debug/index.ts:69`, `signup-load-test/index.ts:160`, `signup-trigger-test/index.ts`, `signup-cleanup-orphan/index.ts:43` | A autorização com service role é “handle == `joaoeduardo`”. O handle é editável pelo próprio usuário (`profiles` UPDATE). Se o fundador trocar de handle, quem pegar esse handle passa a listar e-mails de `auth.users`, criar e excluir contas. Funções de teste de carga em produção | Escalada para service role | pendente |
| S3 | Médio | `supabase/migrations/20260309132427_730cb8bf-….sql:4` (política “Users can create shared drawer invites”); `shared_drawer_members.status` sem CHECK | Quem convida pode inserir o convidado já como `accepted`. **Reproduzido**: o dono passa a ver o perfil privado da vítima, e a gaveta aparece para ela sem aceite | Contorna o perfil privado e o consentimento | corrigido em `0033` (gatilho + CHECK `NOT VALID`) |
| S4 | Alto | (inexistente) | Não há exclusão de conta pelo usuário (LGPD art. 18, VI). `cancelSubscriptionsBeforeDeletion` existe, mas nada o chama | Descumprimento da LGPD | pendente |
| S5 | Médio | `check_signup_availability` (executável por `anon`) | Diz se qualquer e-mail tem conta | Enumeração de e-mails | pendente |
| S6 | Médio | `supabase/functions/login-by-handle/index.ts` | Sem limite de tentativas. Todas as tentativas saem do IP da função, o que anula o rate limit por IP do Supabase Auth | Força bruta de senha por @handle | pendente |
| S7 | Médio | `gnews/index.ts:20-45`, `tmdb/index.ts` | `verify_jwt=false` + CORS `*`; a checagem aceita a própria anon key como “token” | Consumo das cotas pagas de API por terceiros | pendente |
| S8 | Médio | bucket `avatars` (`supabase/migrations/20260308163047_…sql:3`) | Sem `file_size_limit` nem `allowed_mime_types`; o limite só existe no cliente (`AvatarPickerDialog.tsx:162`) | Upload de arquivos grandes ou de tipo arbitrário (ex.: HTML/SVG) em bucket público | pendente |
| S9 | Baixo | `is_premium`, `has_role`, `is_activity_participant` executáveis por `authenticated` (e o último por `anon`) com ID arbitrário | Revelam quem é admin, quem é premium e relações de amizade | Vazamento de metadados | pendente |
| S10 | Baixo | `supabase/migrations/20260109111849_b82a4931-….sql:37` | Item com `drawer_id` de uma gaveta compartilhada alheia aparece para os membros dela | Injeção de spam em gaveta de terceiros | pendente |
| S11 | Baixo | `supabase/migrations/20260324175623_fbf03d3a-….sql:19` | Recomendações para qualquer usuário, não só amigos | Spam e assédio | pendente |
| S12 | Alto | `package-lock.json` / `bun.lock` | Lockfiles divergentes; o `npm audit` aponta `react-router` 7.x com RCE/XSS (só afeta SSR/RSC, que o app não usa) e `cross-spawn`, `lodash`, `ws`, `zod` etc. | Dependências vulneráveis | pendente |
| P1 | Médio | índices | Faltam índices em `friendships(addressee_id)`, `recommendations(receiver_id)` e `shared_drawer_members(user_id)`, usados em quase todas as políticas RLS sociais | Lentidão com o crescimento | corrigido em `0033` (índices em `friendships`, `recommendations`, `shared_drawer_members`) |

### Pontos verificados e em ordem
- Um usuário grátis **não** consegue se dar premium: `premium_grants` não tem privilégio para clientes, `subscriptions` é só leitura, e `is_premium()` lê apenas essas duas tabelas.
- Um usuário **não** consegue virar admin: `user_roles` não tem política de escrita.
- Criar gaveta personalizada exige `is_premium(auth.uid())` na RLS. `copy_curated_drawer` e as funções de IA checam o plano no servidor.
- Nenhum `dangerouslySetInnerHTML` com conteúdo de usuário (o único está em `ui/chart.tsx`, com CSS estático). Links `_blank` usam `noopener noreferrer`.
- Nenhuma service role key no front-end.

## Ação manual necessária

1. **Aplicar a migration `0033_lock_social_insert_status.sql` no Supabase de produção** (pelo fluxo do Lovable, ou pelo SQL Editor do painel).
2. **Procurar abusos antigos de S1/S3** no banco de produção. As amizades e participações forjadas antes da correção continuam válidas. Para identificá-las, compare com as notificações de aceite, por exemplo:
   ```sql
   -- amizades aceitas sem notificação de aceite correspondente (suspeitas)
   SELECT f.* FROM public.friendships f
   WHERE f.status = 'accepted'
     AND NOT EXISTS (SELECT 1 FROM public.notifications n
                     WHERE n.type = 'friend_accepted' AND n.user_id = f.requester_id
                       AND n.related_user_id = f.addressee_id);
   ```
   Revise o resultado antes de apagar qualquer linha (amizades criadas antes do sistema de notificações também aparecem).
