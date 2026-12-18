# Auditoria técnica: Gavetta

> Branch: `audit/hardening`. Data: 18/12/2026.
> Escopo: código do app (`src/`), edge functions (`supabase/functions/`), banco (`supabase/migrations/` e `drizzle/migrations/`), dependências.

## Resumo executivo

O app tinha uma base de segurança boa: todas as 38 tabelas com RLS, todas as funções `SECURITY DEFINER` com `search_path` fixo, RPCs de admin protegidos no servidor e o plano Gavetta+ conferido no banco, não só na interface. Ainda assim, a auditoria encontrou **uma falha crítica**: qualquer pessoa logada podia se declarar “amiga aceita” de qualquer usuário, chamando a API direto. Com isso, passava a ler as gavetas, notas e o perfil privado da vítima. Encontrou também **três falhas altas**:
- funções administrativas protegidas por um @handle editável;
- ausência de exclusão de conta, exigida pela LGPD;
- dependências vulneráveis.

Todas as falhas críticas e altas estão corrigidas nesta branch, assim como a maior parte das médias e baixas. As correções de banco estão em **5 migrations novas** (`drizzle/migrations/0033` a `0037`), idempotentes e com SQL de reversão. **Nenhuma está aplicada em produção ainda** (ver “Ação manual”).

| Verificação | Antes | Depois |
|---|---|---|
| `eslint .` | 144 erros, 38 avisos | **0 erros**, 38 avisos (21 `exhaustive-deps`, 17 `only-export-components`) |
| `tsc --noEmit` | passa | passa |
| `vitest run` | 285/286 (1 falhando) | **333/333** |
| `vite build` | passa | passa |
| Alertas de dependências (produção, `bun audit --prod`) | 66 | 37 (ver S12) |
| `npm ci` | quebrava (lockfile desatualizado) | funciona |

## Como a análise foi feita

- Leitura do código (`src/`, `supabase/functions/`, `supabase/migrations/`, `drizzle/migrations/`).
- **Todas as migrations (69 do Supabase + 38 do Drizzle) foram aplicadas, em ordem, num PostgreSQL 16 local** sobre um esqueleto mínimo do Supabase (`auth`, `storage`, `cron`, `net`, `vault`, papéis `anon`, `authenticated` e `service_role`). As tabelas, políticas e funções citadas aqui vêm do catálogo desse banco.
- Cada falha de banco foi **reproduzida** nesse banco local, simulando usuários com `SET ROLE authenticated` e `auth.uid()`. Depois da correção, foi testada de novo, junto com os fluxos legítimos.
- O estado do banco de produção foi conferido **só com leitura** (consultas `SELECT` no catálogo). Resultado: S1, S3 e S8 estão abertos em produção, há 1 admin, e as políticas batem com o repositório.
- Edge functions conferidas com `deno check`.

## Mapa do projeto

**Front-end** (React 18, Vite, React Router 7, React Query, shadcn/ui)
- Rotas (`src/App.tsx`):
  - públicas: `/welcome`, `/auth`, `/forgot-password`, `/reset-password`, `/signup-help`, `/u/:username`, `/m/:tmdbId`, `/s/:tmdbId` e as páginas legais;
  - protegidas: `/`, `/my-drawers`, `/friends`, `/search`, `/trending`, `/profile`, `/stats`, `/conta/assinatura`, `/gavetta-plus`;
  - só admin: `/import`, `/meu-oscar-2027`, `/admin/*`, `/admin/signup-debug`.
- Tamanho: 25 páginas, cerca de 60 componentes próprios, 21 hooks, 1 contexto (`DrawerContext`) e 30 módulos em `src/lib`.

**Variáveis de ambiente**
- Front: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e `VITE_SUPABASE_PROJECT_ID`. A chave é a anon key, papel `anon`, que pode ser pública.
- Edge functions: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `LOVABLE_SEND_URL`, `ASAAS_*` e as chaves de TMDB, GNews e IA. Todas ficam fora do repositório.

**Banco (schema `public`)**
- 38 tabelas, todas com RLS.
- 51 funções `SECURITY DEFINER`, todas com `search_path` fixo e sem SQL dinâmico com entrada do usuário.
- Tabelas sensíveis:
  - `premium_grants`: só admin;
  - `subscriptions`: o cliente só lê as próprias;
  - `billing_events` e `user_attribution`: só service role;
  - `user_roles`: só leitura.
- Storage: um único bucket, `avatars`, público, com escrita restrita à pasta `<uid>/`.

**Edge functions** (23): cobrança via Asaas (`billing-*`), IA (`extract-titles`, `transcribe-episode`), conteúdo (`tmdb`, `gnews`, `refresh-productions`, `check-content-updates`), e-mail (`auth-email-hook`, `preview-transactional-email`), login (`login-by-handle`), diagnóstico de cadastro (`signup-*`) e, nova, `delete-account`.

## Achados

Severidade: Crítico > Alto > Médio > Baixo.

| # | Sev. | Onde | Descrição | Risco | Status |
|---|---|---|---|---|---|
| S1 | **Crítico** | `supabase/migrations/20260205190742_774e5d64-….sql:34` (política “Users can create friend requests”) | O INSERT em `friendships` só exigia `requester_id = auth.uid()`; o cliente podia mandar `status = 'accepted'`. **Reproduzido**: o atacante passava a ler gavetas, notas, episódios assistidos e o perfil privado de qualquer pessoa | Vazamento de dados pessoais (LGPD) | **Corrigido** (`0033`): gatilho obriga `pending` em inserts vindos do app. Teste: `src/lib/socialInsertStatus.test.ts` |
| S2 | Alto | `supabase/functions/signup-debug`, `signup-load-test`, `signup-trigger-test`, `signup-cleanup-orphan` | A autorização (com service role) era “handle == `joaoeduardo`”. O handle é editável: se o fundador o trocasse, quem pegasse o handle poderia listar e-mails e criar ou excluir contas | Escalada para service role | **Corrigido**: exige o papel `admin` (`has_role`) no servidor; a tela usa `useIsAdmin()` |
| S3 | Médio | `supabase/migrations/20260309132427_730cb8bf-….sql:4` | Quem convidava podia inserir o convidado em gaveta compartilhada já como `accepted`, sem aceite | Contorna o consentimento e o perfil privado | **Corrigido** (`0033`): gatilho + CHECK de status |
| S4 | Alto | (inexistente) | Não havia como o usuário excluir a própria conta (LGPD art. 18, VI) | Descumprimento da LGPD | **Corrigido**: edge function `delete-account` + RPC `delete_user_personal_data` (`0037`) + diálogo no Perfil. Cancela a assinatura no Asaas antes; mantém `billing_events` (obrigação legal, art. 16) |
| S5 | Médio | `check_signup_availability` | Diz se um e-mail já tem conta | Enumeração de e-mails | **Risco aceito**: o próprio cadastro do Supabase (`Auth.tsx`) já revela isso, e a mensagem ajuda o usuário. Mudar exigiria redesenhar o cadastro |
| S6 | Médio | `supabase/functions/login-by-handle/index.ts` | Sem limite de tentativas; todas as tentativas saem do IP da função, o que anula o limite do Supabase Auth | Força bruta de senha por @handle | **Corrigido** (`0034` + função): 10 tentativas por @handle e 30 por IP a cada 15 min, com chaves em hash SHA-256 |
| S7 | Médio → Baixo | `gnews/index.ts`, `tmdb/index.ts` | `verify_jwt=false` e CORS `*` | Uso das cotas pagas por terceiros | **Parcial**: o `gnews` já validava a sessão; agora exige `sub` e papel `authenticated` de forma explícita. As ações públicas do `tmdb` são intencionais (páginas públicas). Os logs com ID de usuário foram removidos. Recomendação: rate limit no `tmdb` |
| S8 | Médio | bucket `avatars` | Sem limite de tamanho nem de tipo; o limite só existia no navegador | Upload de arquivos grandes ou de HTML/SVG em bucket público | **Corrigido** (`0035`): 2 MB; JPEG, PNG e WebP |
| S9 | Baixo | `is_premium`, `has_role`, `is_activity_participant` | Executáveis com ID arbitrário; o último até por `anon` | Revela quem é admin ou premium | **Parcial** (`0036`): `is_activity_participant` revogado de `anon`. `has_role` e `is_premium` continuam: as políticas RLS dependem delas. Risco baixo aceito |
| S10 | Baixo | `supabase/migrations/20260109111849_b82a4931-….sql:37` | Era possível pôr item próprio numa gaveta compartilhada de outra pessoa (pelo `drawer_id`) | Spam em gaveta alheia | **Corrigido** (`0036`): `can_use_drawer_id()` no INSERT/UPDATE |
| S11 | Baixo | `supabase/migrations/20260324175623_fbf03d3a-….sql:19` | Recomendações para qualquer usuário, não só amigos | Spam e assédio | **Corrigido** (`0036`): exige amizade aceita (a interface já só oferecia amigos) |
| S12 | Alto | `package.json`, `bun.lock`, `package-lock.json` | Lockfiles divergentes; `react-router` com alertas críticos; `vitest` e `testing-library` em `dependencies`; `bun.lock` apontando para espelho privado | Dependências vulneráveis | **Parcial**: `react-router-dom` ^7.18.8, `vitest` ^4.1.12, libs de teste em `devDependencies`, lockfiles regenerados. Os 37 alertas restantes estão em ferramentas de build e lint (Vite 5, ESLint, Tailwind), em `ws` (só Node), em `lodash` (via `recharts`) e no `zod` 3. Ver “Riscos residuais” |
| P1 | Médio | índices | Faltavam índices em `friendships(addressee_id)`, `recommendations(receiver_id, sender_id)` e `shared_drawer_members(user_id)`, usados nas políticas sociais | Lentidão com o crescimento | **Corrigido** (`0033`) |
| Q1 | Médio | `src/pages/PublicProfile.tsx` | O filtro do perfil público usava `"to_watch"`, mas o id da gaveta é `"to-watch"` | A seção “Quero ver” do perfil público nunca mostrava nada | **Corrigido** |
| Q2 | Baixo | 60+ arquivos | 144 erros de lint (122 `any`), `console.log` de depuração, `@ts-ignore`, componente `AddFriendDialog` e `App.css` sem uso, teste desatualizado | Manutenção | **Corrigido**: lint zerado com tipos reais, logs removidos, código morto apagado, teste atualizado |
| Q3 | Baixo | `RecommendDialog.tsx` | Botão só com ícone, sem nome acessível | Acessibilidade | **Corrigido** (`aria-label`) |

### Pontos verificados e em ordem
- Um usuário grátis **não** consegue se dar Gavetta+: `premium_grants` só aceita admin, `subscriptions` é só leitura, e `is_premium()` só lê essas duas tabelas. Coberto por teste.
- Um usuário **não** consegue virar admin: `user_roles` não tem política de escrita. Coberto por teste.
- Gaveta personalizada, temas extras, importação por IA (5/mês) e podcast são conferidos **no servidor**. Coberto por teste.
- `billing-webhook` valida o token em tempo constante e deduplica eventos por `provider_event_id`.
- Nenhum `dangerouslySetInnerHTML` com conteúdo de usuário; links `_blank` usam `noopener noreferrer`.
- **Segredos:** nenhum segredo versionado. O `.env` contém só a anon key (papel `anon`, pública por natureza). Nada precisa de rotação.

## Mudanças de comportamento visíveis ao usuário

Nenhuma regra de negócio mudou: o que é grátis e o que é Gavetta+ continua igual.

| Mudança | Por quê |
|---|---|
| **Novo botão “Excluir minha conta”** no Perfil, que pede para digitar EXCLUIR. Fica oculto para admin | Exigência da LGPD (S4) |
| **Mensagem “Muitas tentativas”** no login depois de 10 erros seguidos no mesmo @handle (ou 30 no mesmo IP) em 15 min | Proteção contra força bruta (S6) |
| **A seção “Quero ver” do perfil público passa a aparecer** | Correção de bug (Q1) |
| Avatar: só JPEG, PNG ou WebP até 2 MB. A interface já recorta e envia JPEG, então o uso normal não muda | S8 |
| Recomendações só para amigos. A interface já só oferecia amigos | S11 |
| Amizades e convites de gaveta não podem mais nascer “aceitos”. A interface sempre criava como pendente | S1, S3 |
| As telas de diagnóstico de cadastro passam a liberar quem tem papel `admin`, não o @handle `joaoeduardo`. Hoje são a mesma pessoa | S2 |

## Testes adicionados

- `src/test/supabaseDb.ts`: monta um banco PGlite com o esqueleto do Supabase e **todas as migrations reais**, em ordem.
- `src/test/criticalRules.test.ts` (38 testes):
  - **Plano grátis**: não cria gaveta personalizada nem usa tema extra; 5 importações por mês e depois `IMPORT_QUOTA`; podcast só no Gavetta+; não zera a cota apagando o histórico.
  - **Gavetta+**: assinatura ativa libera; cancelada vale até o fim do período e depois expira.
  - **Admin**: 8 RPCs `admin_*` recusam usuário comum e anônimo; ninguém se promove a admin nem se dá premium escrevendo nas tabelas; o admin concede e revoga cortesia; não concede a si mesmo; cortesia expirada não vale.
  - **Isolamento**: um usuário não lê, altera, apaga nem grava dados de outro; anônimo não lê dados privados.
- `src/lib/socialInsertStatus.test.ts` (S1, S3), `src/components/DeleteAccountDialog.test.tsx` (S4).

## Riscos residuais e recomendações

1. **Vite 5**: tem alerta crítico no servidor de desenvolvimento. Não afeta o site publicado. Recomendo subir para o Vite 6 ou 7 numa mudança separada, porque é uma versão major.
2. **`strict: false` no TypeScript**: recomendo ativar aos poucos (`strictNullChecks` primeiro).
3. **Bundle principal acima de 500 kB**: recomendo carregar as rotas sob demanda (`React.lazy`), começando pelo `/admin`.
4. **E-mail de marketing**: não há fluxo de consentimento (opt-in). Antes de enviar anúncios por e-mail, é preciso coletar esse consentimento (LGPD).
5. **`recommendations`**: quem recebe pode alterar o `sender_id` no UPDATE. O impacto é baixo; dá para corrigir com um gatilho semelhante aos de `friendships`.
6. **Perfil público**: visitantes não logados não veem os itens, porque a política é só `TO authenticated`. Pode ser intencional; vale confirmar.
7. **Premiações** (`AwardsBadge`, `AwardsDialog`, `useAwards`, função `awards`): o código existe, mas não está ligado a nenhuma tela. Decidir se usa ou remove.
8. **`bun.lockb`** (binário antigo), `@tailwindcss/typography` e alguns componentes `ui/` do shadcn estão sem uso. Mantidos por segurança.
9. `tmdb`: sem limite de chamadas nas ações públicas.

## Ação manual necessária

1. **Aplicar as migrations novas no Supabase de produção, em ordem:**
   - `0033_lock_social_insert_status.sql` (S1, S3, P1);
   - `0034_login_attempt_rate_limit.sql` (S6);
   - `0035_avatars_bucket_limits.sql` (S8);
   - `0036_social_write_scoping.sql` (S9, S10, S11);
   - `0037_account_deletion.sql` (S4).
2. **Publicar as edge functions alteradas.** Como o `_shared/` mudou, o mais seguro é publicar todas. As que mudaram diretamente:
   - `delete-account` (nova);
   - `login-by-handle`, `gnews`, `tmdb`;
   - `signup-debug`, `signup-load-test`, `signup-trigger-test`, `signup-cleanup-orphan`;
   - `billing-*`, `auth-email-hook`, `extract-titles`, `transcribe-episode`.

   A ordem importa: aplique as migrations **antes** de publicar `login-by-handle` e `delete-account`. Se não for possível, essas funções falham de forma segura: o login segue sem limite e a exclusão retorna erro.
3. **Procurar abusos antigos de S1 e S3.** Amizades e participações forjadas antes da correção continuam valendo. Para encontrar as suspeitas:
   ```sql
   -- amizades aceitas sem notificação de aceite correspondente
   SELECT f.* FROM public.friendships f
   WHERE f.status = 'accepted'
     AND NOT EXISTS (SELECT 1 FROM public.notifications n
                     WHERE n.type = 'friend_accepted' AND n.user_id = f.requester_id
                       AND n.related_user_id = f.addressee_id);
   ```
   Revise antes de apagar: amizades criadas antes de existirem notificações também aparecem.
4. **Política de privacidade**: mencionar a exclusão de conta pelo app e o que fica guardado depois dela (registros de cobrança, por obrigação legal).
