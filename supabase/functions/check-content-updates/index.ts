const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { shouldNotify } from './notificationFilters.ts';
import { brToday, daysUntil } from './dateHelpers.ts';
import { checkStreamingArrivals } from './streamingArrivals.ts';
import { brandChanges, episodeCode, episodeToAnnounce, isFirstCheck, seasonToAnnounce, shouldSendArrivalAlert, withinCooldown } from './updateRules.ts';

const RULES_VERSION = '2026-12-22-dia2';
const TMDB_TOKEN = Deno.env.get('TMDB_TOKEN');
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

const TMDB_HEADERS = {
  "Authorization": `Bearer ${TMDB_TOKEN}`,
  "Accept": "application/json"
};

async function fetchTMDB(endpoint: string): Promise<unknown> {
  const response = await fetch(`${TMDB_BASE_URL}${endpoint}`, {
    method: "GET",
    headers: TMDB_HEADERS
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`TMDB API error ${response.status}: ${body}`);
  }
  return response.json();
}

interface ProviderEntry {
  provider_id: number;
  provider_name: string;
}

interface WatchProviders {
  flatrate?: ProviderEntry[];
  rent?: ProviderEntry[];
  buy?: ProviderEntry[];
}


function getRentProviderNames(providers: WatchProviders | null): string[] {
  if (!providers) return [];
  const names = new Set<string>();
  for (const entry of providers.rent || []) names.add(entry.provider_name);
  return [...names].sort();
}

function getBuyProviderNames(providers: WatchProviders | null): string[] {
  if (!providers) return [];
  const names = new Set<string>();
  for (const entry of providers.buy || []) names.add(entry.provider_name);
  return [...names].sort();
}

// brToday/daysUntil vivem em ./dateHelpers.ts e são testados unitariamente


/** Data de estreia nos cinemas no Brasil (tipos 2/3 do TMDB) */
async function getBrTheatricalDate(movieId: string): Promise<string | null> {
  try {
    const res = await fetchTMDB(`/movie/${movieId}/release_dates`) as {
      results?: Array<{ iso_3166_1: string; release_dates: Array<{ type: number; release_date: string }> }>;
    };
    const br = res.results?.find((r) => r.iso_3166_1 === 'BR');
    if (!br) return null;
    const theatrical = br.release_dates
      .filter((r) => r.type === 2 || r.type === 3)
      .map((r) => r.release_date)
      .sort()[0];
    return theatrical ? theatrical.slice(0, 10) : null;
  } catch {
    return null;
  }
}


serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Missing Supabase credentials');
    if (!TMDB_TOKEN) throw new Error('Missing TMDB_TOKEN');

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const { data: authorized, error: authorizationError } = await supabase.rpc('verify_content_update_token', { _token: token });
    if (authorizationError || !authorized) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const streaming = await checkStreamingArrivals(supabase, TMDB_TOKEN);


    // A bounded, leased batch resumes where earlier runs stopped; assignments are paginated.
    const { data: claimed, error: claimError } = await supabase.rpc('claim_content_update_batch', { _limit: 30 });
    if (claimError) throw claimError;
    const assignments: Array<{ id: string; user_id: string; production_id: string; production_type: string; production_data: unknown; drawer_id: string }> = [];
    for (const title of claimed || []) {
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from('user_drawer_assignments')
          .select('id,user_id,production_id,production_type,production_data,drawer_id')
          .eq('production_id', title.production_id).eq('production_type', title.production_type)
          .order('id').range(offset, offset + 499);
        if (error) throw error;
        assignments.push(...(data || []));
        if (!data || data.length < 500) break;
      }
    }
    if (!assignments.length) {
      if (streaming.hasMore) { const dispatched = await supabase.rpc('dispatch_content_update'); if (dispatched.error) throw dispatched.error; }
      return new Response(JSON.stringify({ message: 'No catalogue titles due', rules_version: RULES_VERSION, streaming }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Group by unique production to avoid duplicate TMDB calls
    const productionMap = new Map<string, {
      productionId: string;
      productionType: string;
      userIds: Set<string>;
      oldData: Record<string, unknown>;
      // userId -> true if ALL assignments of this production for this user are in "watched"
      userDrawers: Map<string, Set<string>>;
    }>();

    for (const a of assignments) {
      const key = `${a.production_type}:${a.production_id}`;
      if (!productionMap.has(key)) {
        productionMap.set(key, {
          productionId: a.production_id,
          productionType: a.production_type,
          userIds: new Set([a.user_id]),
          oldData: (a.production_data as Record<string, unknown>) || {},
          userDrawers: new Map([[a.user_id, new Set([a.drawer_id as string])]]),
        });
      } else {
        const p = productionMap.get(key);
        if (!p) continue;
        p.userIds.add(a.user_id);
        const set = p.userDrawers.get(a.user_id) ?? new Set<string>();
        set.add(a.drawer_id as string);
        p.userDrawers.set(a.user_id, set);
      }
    }


    console.log(`Checking ${productionMap.size} unique productions for updates...`);

    // Fetch all user notification preferences
    const allUserIds = new Set<string>();
    for (const prod of productionMap.values()) {
      for (const uid of prod.userIds) allUserIds.add(uid);
    }

    const prefsData: Array<Record<string, boolean> & { user_id: string }> = [];
    const ids = [...allUserIds];
    for (let offset = 0; offset < ids.length; offset += 300) {
      const { data, error } = await supabase.from('notification_preferences')
        .select('user_id, streaming_changes, new_seasons, new_episodes, upcoming_content, rental_arrival, purchase_arrival, watched_availability').in('user_id', ids.slice(offset, offset + 300));
      if (error) throw error;
      prefsData.push(...(data || []) as Array<Record<string, boolean> & { user_id: string }>);
    }

    const userPrefs = new Map<string, Record<string, boolean>>();
    for (const p of prefsData || []) {
      userPrefs.set(p.user_id, p);
    }
    const streamingUsers = new Set<string>();
    for (let offset = 0; offset < ids.length; offset += 300) {
      const selected = await supabase.from('user_streaming_services').select('user_id').in('user_id',ids.slice(offset,offset+300));
      if (selected.error) throw selected.error;
      const selectedUsers = [...new Set((selected.data || []).map(s => s.user_id))];
      for (let i = 0; i < selectedUsers.length; i += 10) {
        await Promise.all(selectedUsers.slice(i,i+10).map(async userId => {
          const eligible = await supabase.rpc('streaming_alerts_eligible',{ _user_id: userId });
          if (eligible.error) throw eligible.error;
          if (eligible.data) streamingUsers.add(userId);
        }));
      }
    }

    // Helper: check if user wants this notification type
    // (availability rules live in ./notificationFilters.ts and are unit-tested)
    const userWants = (
      userId: string,
      type: string,
      drawerIds?: Set<string>
    ): boolean => !(type === 'streaming_change' && streamingUsers.has(userId) && drawerIds?.has('to-watch')) && shouldNotify(userPrefs.get(userId), type, drawerIds);



    let notificationsCreated = 0;
    const failures: string[] = [];
    const entries = [...productionMap.entries()];

    // Process in batches of 5
    for (let i = 0; i < entries.length; i += 5) {
      const batch = entries.slice(i, i + 5);

      await Promise.allSettled(
        batch.map(async ([_key, prod]) => {
          try {
            const mediaType = prod.productionType === 'movie' ? 'movie' : 'tv';
            const numericId = prod.productionId.replace(/^(tmdb-)?(movie|tv)-/, '');

            const { data: checkpoint, error: checkpointError } = await supabase.from('content_update_progress').select('snapshot').eq('production_id', prod.productionId).eq('production_type', prod.productionType).maybeSingle();
            if (checkpointError) throw checkpointError;
            if (checkpoint?.snapshot && typeof checkpoint.snapshot === 'object') prod.oldData = checkpoint.snapshot as Record<string, unknown>;
            // Primeira verificação do título: só registra o estado atual. Sem isso, todo serviço
            // e toda temporada antiga apareciam como "novidade" no dia em que o título entrava na fila.
            const firstCheck = isFirstCheck(checkpoint?.snapshot as Record<string, unknown> | null);
            const today = brToday();
            const alertLog = { ...((prod.oldData._availability_alerts as Record<string, string>) || {}) };
            const canAlert = (key: string) => !firstCheck && !withinCooldown(alertLog[key], today);
            // Fetch current TMDB data
            const details = await fetchTMDB(`/${mediaType}/${numericId}?language=pt-BR`) as Record<string, unknown>;
            const { data: providerCache, error: providerCacheError } = await supabase.from('title_provider_snapshot').select('checked_at,watch_providers,lease_until').eq('media_type',mediaType).eq('tmdb_id',Number(numericId)).maybeSingle();
            if (providerCacheError) throw providerCacheError;
            const cachedToday = providerCache?.checked_at && providerCache.watch_providers && brToday(Date.parse(providerCache.checked_at)) === brToday();
            const personalTitleTracked = [...prod.userIds].some(uid => streamingUsers.has(uid) && prod.userDrawers.get(uid)?.has('to-watch'));
            // Eligible personal titles are fetched only by the leased daily worker. If it is still
            // pending or retrying, retain the last successful offers rather than making a duplicate call.
            const providersRes = !cachedToday && !personalTitleTracked ? await fetchTMDB(`/${mediaType}/${numericId}/watch/providers`) as { results?: { BR?: WatchProviders } } : null;
            const newProviders = cachedToday ? providerCache?.watch_providers as WatchProviders
              : personalTitleTracked ? prod.oldData.watch_providers as WatchProviders || null
              : providersRes?.results?.BR || null;
            const oldProviders = (prod.oldData.watch_providers as WatchProviders) || null;

            const title = (details.title || details.name || 'Conteúdo') as string;
            const notifications: { user_id: string; type: string; title: string; message: string; related_content_id: string; facts?: Record<string, unknown> }[] = [];

            // 1. Mudança em "Disponível em" (assinatura). Variações do mesmo serviço (com anúncios,
            // canais) contam como um serviço só, e o mesmo serviço não gera aviso de novo por 14 dias.
            const changes = brandChanges(oldProviders, newProviders);
            const added = changes.added.filter((b) => canAlert(`flat:${b}`));
            const removed = changes.removed.filter((b) => canAlert(`flat:${b}`));
            for (const b of [...changes.added, ...changes.removed]) if (!firstCheck) alertLog[`flat:${b}`] = today;
            if (added.length > 0 || removed.length > 0) {
              let message = '';
              if (added.length > 0) message += `${title} agora está disponível em: ${added.join(', ')}. `;
              if (removed.length > 0) message += `Saiu de: ${removed.join(', ')}.`;

              for (const userId of prod.userIds) {
                if (!userWants(userId, 'streaming_change', prod.userDrawers.get(userId))) continue;
                notifications.push({
                  user_id: userId,
                  type: 'streaming_change',
                  title: `📺 Mudança em "Disponível em"`,
                  message: message.trim(),
                  related_content_id: prod.productionId,
                });
              }
            }

            if (mediaType === 'movie') {
              // 2. "Filme disponível no VOD" — aluguel
              const oldRent = getRentProviderNames(oldProviders);
              const newRent = getRentProviderNames(newProviders);
              const rentArrived = oldRent.length === 0 && newRent.length > 0;
              if (rentArrived && canAlert('rent')) {
                for (const userId of prod.userIds) {
                  if (!userWants(userId, 'rental_arrival', prod.userDrawers.get(userId))) continue;
                  notifications.push({
                    user_id: userId,
                    type: 'rental_arrival',
                    title: `💵 Filme disponível no VOD`,
                    message: `${title} já pode ser alugado em: ${newRent.join(', ')}.`,
                    related_content_id: prod.productionId,
                  });
                }
              }

              // 3. "Filme disponível no VOD" — compra
              const oldBuy = getBuyProviderNames(oldProviders);
              const newBuy = getBuyProviderNames(newProviders);
              if (rentArrived && !firstCheck) alertLog.rent = today;
              const buyArrived = oldBuy.length === 0 && newBuy.length > 0;
              const shouldAlertBuy = shouldSendArrivalAlert(buyArrived, firstCheck, alertLog.buy, today);
              if (buyArrived && !firstCheck) alertLog.buy = today;
              if (shouldAlertBuy) {
                for (const userId of prod.userIds) {
                  if (!userWants(userId, 'purchase_arrival', prod.userDrawers.get(userId))) continue;
                  notifications.push({
                    user_id: userId,
                    type: 'purchase_arrival',
                    title: `🛒 Filme disponível no VOD`,
                    message: `${title} já pode ser comprado em: ${newBuy.join(', ')}.`,
                    related_content_id: prod.productionId,
                  });
                }
              }

              // 4. Estreia nos cinemas do Brasil
              // Só a data de estreia nos cinemas do Brasil. Sem ela, não avisa: a data mundial
              // (geralmente a dos EUA) fazia o aviso "estreia hoje" chegar no dia errado.
              const brRelease = await getBrTheatricalDate(numericId);
              if (brRelease) {
                const d = daysUntil(brRelease);
                if (d === 0) {
                  for (const userId of prod.userIds) {
                    if (!userWants(userId, 'upcoming_content')) continue;
                    notifications.push({
                      user_id: userId,
                      type: 'upcoming_content',
                      title: `🍿 Filme estreia nos cinemas`,
                      message: `${title} estreia hoje nos cinemas!`,
                      related_content_id: prod.productionId,
                    });
                  }
                } else if (d === 7) {
                  for (const userId of prod.userIds) {
                    if (!userWants(userId, 'upcoming_content')) continue;
                    notifications.push({
                      user_id: userId,
                      type: 'upcoming_content',
                      title: `🎟️ Filme estreia nos cinemas em breve`,
                      message: `${title} chega aos cinemas em %%${brRelease}%%.`,
                      related_content_id: prod.productionId,
                    });
                  }
                }
              }
            }

            // 5. Séries: temporadas e episódios
            if (mediaType === 'tv') {
              const lastEpisode = details.last_episode_to_air as Record<string, unknown> | null;
              const nextEpisode = details.next_episode_to_air as Record<string, unknown> | null;
              const oldNextEpisode = prod.oldData.next_episode_to_air as Record<string, unknown> | null;
              const seasons = (details.seasons as Array<Record<string, unknown>>) || [];

              // 5a. "Nova temporada disponível": temporada que estreou hoje ou nos últimos 2 dias.
              // (Antes comparava com number_of_seasons, que já inclui temporadas só anunciadas;
              // a temporada nova era "absorvida" antes de estrear e o aviso não saía.)
              const season = seasonToAnnounce(seasons, prod.oldData._notified_season as number | undefined);
              if (season) {
                for (const userId of prod.userIds) {
                  if (!userWants(userId, 'new_season')) continue;
                  notifications.push({
                    user_id: userId,
                    type: 'new_season',
                    title: season.daysAgo === 0 ? `🎬 Nova temporada hoje` : `🎬 Nova temporada disponível`,
                    // No dia da estreia a verificação pode rodar antes do horário de lançamento.
                    message: season.daysAgo === 0 ? `A temporada ${season.season} de ${title} estreia hoje!` : `A temporada ${season.season} de ${title} já está disponível!`,
                    related_content_id: prod.productionId,
                    facts: { season: season.season, episode: null, date: season.air_date, phase: 'available' },
                  });
                }
                prod.oldData._notified_season = season.season;
              }

              // 5b. "Nova temporada em breve" — 7 dias antes da estreia da temporada
              const upcomingSeason = seasons.find((s) => {
                const air = s.air_date as string | undefined;
                const n = s.season_number as number;
                return n > 0 && air ? daysUntil(air) === 7 : false;
              });
              if (upcomingSeason) {
                for (const userId of prod.userIds) {
                  if (!userWants(userId, 'new_season')) continue;
                  notifications.push({
                    user_id: userId,
                    type: 'new_season',
                    title: `📅 Nova temporada em breve`,
                    message: `A temporada ${upcomingSeason.season_number} de ${title} estreia em %%${upcomingSeason.air_date}%%.`,
                    related_content_id: prod.productionId,
                  });
                }
              }

              // 5d. "Novo episódio": saiu hoje ou nos últimos 2 dias e ainda não foi avisado.
              // O TMDB demora a mover o episódio para last_episode_to_air; o próximo episódio
              // guardado na verificação anterior também conta quando a data dele já chegou.
              const notifiedEpisode = prod.oldData._notified_episode as { season: number; episode: number } | undefined;
              const episode = episodeToAnnounce([lastEpisode, nextEpisode, oldNextEpisode], notifiedEpisode);
              // O primeiro episódio de uma temporada já sai no aviso de temporada nova.
              if (episode && !(season && episode.season === season.season && episode.episode === 1)) {
                const code = episodeCode(episode.season, episode.episode);
                for (const userId of prod.userIds) {
                  if (!userWants(userId, 'new_episodes')) continue;
                  const { data: watched, error: watchedError } = await supabase.from('watched_episodes').select('id').eq('user_id', userId).eq('tmdb_tv_id', Number(numericId)).eq('season_number', episode.season).eq('episode_number', episode.episode).limit(1);
                  if (watchedError) throw watchedError;
                  if (watched?.length) continue;
                  notifications.push({
                    user_id: userId,
                    type: 'new_episodes',
                    title: episode.daysAgo === 0 ? `🆕 Novo episódio hoje` : `🆕 Novo episódio disponível`,
                    message: `${title} ${code}${episode.name ? ` — ${episode.name}` : ''} ${episode.daysAgo === 0 ? 'estreia hoje!' : 'já está disponível!'}`,
                    related_content_id: prod.productionId,
                    facts: { season: episode.season, episode: episode.episode, date: episode.air_date, phase: 'available' },
                  });
                }
              }
              if (episode) prod.oldData._notified_episode = { season: episode.season, episode: episode.episode };

              // 5e. "Em breve novo episódio" — 2 dias antes
              if (nextEpisode) {
                const airDate = nextEpisode.air_date as string | undefined;
                if (airDate && daysUntil(airDate) === 2) {
                  const nextSeasonNum = nextEpisode.season_number as number;
                  const nextEpNum = nextEpisode.episode_number as number;
                  for (const userId of prod.userIds) {
                    if (!userWants(userId, 'upcoming_content')) continue;
                    notifications.push({
                      user_id: userId,
                      type: 'upcoming_content',
                      title: `⏳ Em breve novo episódio`,
                      message: `${title} S${String(nextSeasonNum).padStart(2, '0')}E${String(nextEpNum).padStart(2, '0')} estreia em %%${airDate}%%.`,
                      related_content_id: prod.productionId,
                    });
                  }
                }
              }

            }



            // Stable event identity uses structured offer/season/episode/date facts, never the heading.
            for (const notif of notifications) {
              const episodeMatch = notif.message.match(/S(\d+)E(\d+)/);
              const seasonMatch = notif.message.match(/temporada (\d+)/i);
              const dateMatch = notif.message.match(/%%(\d{4}-\d{2}-\d{2})%%/);
              const availability = ['streaming_change', 'rental_arrival', 'purchase_arrival'].includes(notif.type);
              const offers = (providers: WatchProviders | null) => ({ subscription: (providers?.flatrate || []).map(p => p.provider_id).sort(), rent: (providers?.rent || []).map(p => p.provider_id).sort(), buy: (providers?.buy || []).map(p => p.provider_id).sort() });
              const identity = notif.facts ?? (availability ? { before: offers(oldProviders), after: offers(newProviders), day: brToday() }
                : { season: episodeMatch ? Number(episodeMatch[1]) : seasonMatch ? Number(seasonMatch[1]) : null, episode: episodeMatch ? Number(episodeMatch[2]) : null, date: dateMatch?.[1] || (mediaType === 'movie' ? details.release_date : (details.last_episode_to_air as Record<string, unknown> | null)?.air_date) || brToday(), phase: notif.message.includes('%%') ? 'upcoming' : 'available' });
              const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(identity)));
              const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2,'0')).join('');
              const context = { production_id: prod.productionId, production_title: title, poster_path: details.poster_path, ...identity };
              const { facts: _facts, ...row } = notif;
              const { error: insertError } = await supabase.from('notifications').insert({ ...row, event_key: `${notif.type}:${prod.productionId}:${hash}`, context });
              if (insertError && insertError.code !== "23505") throw insertError;
              if (!insertError) notificationsCreated++;
            }

            const snapshot = {
              ...prod.oldData, watch_providers: newProviders, number_of_seasons: details.number_of_seasons,
              number_of_episodes: details.number_of_episodes, last_episode_to_air: details.last_episode_to_air,
              status: details.status, next_episode_to_air: details.next_episode_to_air, _last_update_check: new Date().toISOString(),
              _availability_alerts: alertLog,
            };
            const { error: progressError } = await supabase.from('content_update_progress').update({ snapshot, last_success: new Date().toISOString(), next_attempt: new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString(), lease_until: null, last_error: null }).eq('production_id', prod.productionId).eq('production_type', prod.productionType);
            if (progressError) throw progressError;

          } catch (error) {
            const message = error instanceof Error ? error.message : 'Update failed';
            failures.push(prod.productionId);
            await supabase.from('content_update_progress').update({ lease_until: null, next_attempt: new Date(Date.now() + 15 * 60 * 1000).toISOString(), last_error: message.slice(0,500) }).eq('production_id', prod.productionId).eq('production_type', prod.productionType);
            console.error(`Error checking ${prod.productionId}:`, message);
          }
        })
      );

      if (i + 5 < entries.length) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }

    const summary = {
      // Marca a versão das regras, para conferir pelo banco (net._http_response) qual está publicada.
      rules_version: RULES_VERSION,
      productions_checked: productionMap.size,
      notifications_created: notificationsCreated,
      failed_productions: failures,
      timestamp: new Date().toISOString(),
      streaming,
    };

    console.log('Check complete:', JSON.stringify(summary));
    // Continue only while the bounded queue has work; no permanent high-frequency polling.
    if ((claimed || []).length === 30 || streaming.hasMore) {
      const { error: dispatchError } = await supabase.rpc('dispatch_content_update');
      if (dispatchError) console.error('Unable to continue catalogue batch:', dispatchError.message);
    }


    return new Response(JSON.stringify(summary), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Check error:', errorMessage);
    let clientMsg = 'An unexpected error occurred.';
    if (error instanceof Error) {
      const m = error.message.toLowerCase();
      if (m.includes('timeout') || m.includes('abort')) clientMsg = 'Service temporarily unavailable.';
      else if (m.includes('key') || m.includes('config') || m.includes('credential')) clientMsg = 'Service configuration error.';
      else if (m.includes('api') || m.includes('fetch')) clientMsg = 'Unable to retrieve data. Try again.';
    }
    return new Response(JSON.stringify({ error: clientMsg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});
