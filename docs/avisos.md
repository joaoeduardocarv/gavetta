# Avisos e notificações do Gavetta

Inventário revisado no Dia 2 do plano (22/12/2026). Toda mudança em avisos deve manter esta tabela atualizada.

## Os 16 tipos

| Tipo | O que avisa | Quem cria | Quem recebe | Preferência (Configurações) | Ao tocar |
|---|---|---|---|---|---|
| `friend_request` | Pedido de amizade | Gatilho em `friendships` (novo pedido) | Quem foi convidado | Sempre (exige resposta) | Amigos |
| `friend_accepted` | Amizade aceita | Gatilho em `friendships` (aceite) | Quem pediu | `friendship_updates` | Amigos |
| `recommendation` | Amigo indicou um título | Gatilho em `recommendations` | Quem recebeu a indicação | `recommendations` | Abre o título com o comentário |
| `activity_like` | Curtida na sua atividade | Gatilho em `activity_likes` (1 por pessoa por atividade) | Dono da atividade | `activity_likes` | Abre a atividade |
| `activity_comment` | Comentário na sua atividade | Gatilho em `activity_comments` | Dono da atividade | `activity_comments` | Abre a atividade no comentário |
| `shared_drawer_invite` | Convite para editar uma gavetta | Gatilho em `shared_drawer_members` | Convidado | Sempre (exige resposta) | Pendências ou a gavetta, se já aceito |
| `drawer_new_title` | Título novo numa coleção ou gavetta que você segue | Gatilhos em `curated_drawer_items` e `user_drawer_assignments` | Seguidores com Gavetta+ (gavettas de usuários: no máximo 1 a cada 6 h) | `followed_updates` | Abre o título |
| `event_update` | Meu Oscar abriu, saíram os indicados oficiais, resultado | Gatilho em `oscar_editions` | Todos (abertura) ou participantes | `event_updates` | `/meu-oscar-2027` |
| `admin_notice` | Recado do Gavetta | `admin_send_notice` (admin) | Todos ou selecionados, exceto contas bloqueadas | Sempre | Nada a abrir: o texto já aparece inteiro |
| `streaming_change` | Entrou ou saiu de um streaming (assinatura) | Rotina `check-content-updates` | Quem tem o título, exceto se estiver só em Assistidos (a menos que `watched_availability` esteja ligado) | `streaming_changes` | Abre o título em "Disponível em" |
| `streaming_change` (Gavetta+) | Chegou a um dos **seus** streamings | `complete_streaming_arrivals` | Gavetta+ com streamings escolhidos, títulos de Para Assistir | `streaming_arrivals` | Lista os títulos; toque abre cada um |
| `rental_arrival` | Filme disponível para alugar | Rotina | Quem tem o filme | `rental_arrival` | Abre o título |
| `purchase_arrival` | Filme disponível para comprar | Rotina | Quem tem o filme | `purchase_arrival` | Abre o título |
| `upcoming_content` | Estreia nos cinemas do Brasil (7 dias antes e no dia) e episódio em 2 dias | Rotina | Quem tem o título | `upcoming_content` | Abre o título |
| `new_season` | Temporada nova (7 dias antes, no dia ou até 2 dias depois) | Rotina | Quem tem a série | `new_seasons` | Abre a série nos episódios |
| `new_episodes` | Episódio novo (no dia ou até 2 dias depois), se ainda não foi marcado como visto | Rotina | Quem tem a série | `new_episodes` | Abre a série nos episódios |
| `activity` | Tipo antigo, sem nenhum gerador hoje | — | — | — | — |

Os avisos sociais e de eventos passam por `write_event_notification`, que respeita a preferência e não duplica (`event_key` único por usuário).

## Rotina de catálogo (`check-content-updates`)

- **Agenda:** o `pg_cron` dispara a cada 6 h. Cada título volta para a fila 5 h 30 depois da última verificação, então todo título é verificado 4 vezes por dia, perto de 3 h, 9 h, 15 h e 21 h de Brasília. Antes do Dia 2 eram só 2 vezes.
- **Fuso:** "hoje" é sempre o dia de Brasília (UTC−3).
- **Primeira verificação de um título:** só registra o estado. Não gera aviso de streaming, aluguel ou compra.
- **Episódios e temporadas:** avisa o que estreou hoje ou nos últimos 2 dias e guarda o que já foi avisado (`_notified_episode` e `_notified_season` no snapshot). O TMDB costuma demorar para atualizar o último episódio; por isso o próximo episódio guardado na verificação anterior também conta quando a data dele chega.
- **No dia da estreia** o texto diz "estreia hoje", porque a verificação da manhã pode rodar antes do horário de lançamento. Do dia seguinte em diante diz "já está disponível".
- **Streaming:**
  - variações do mesmo serviço (com anúncios, canais da Amazon ou da Apple, planos premium) contam como um serviço só;
  - o mesmo serviço não gera aviso de novo para o mesmo título por 14 dias (`_availability_alerts`), porque os dados do TMDB/JustWatch "piscam".
- **Estreia nos cinemas:** só com a data brasileira do TMDB. Sem ela, não avisa.
- **Conferir qual versão está publicada:** o resumo de cada execução traz `rules_version` e fica gravado em `net._http_response`.

## Pendências registradas

- Checar bloqueio entre contas nos avisos sociais: fica para o Dia 4 (amizades). Hoje há 0 contas bloqueadas.
- O agendamento `refresh-productions-weekly` roda a cada 6 h, apesar do nome, e a chamada dele estoura o tempo de 5 s do `pg_net`. Revisar junto com o Dia 6.
