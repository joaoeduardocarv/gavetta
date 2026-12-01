import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'npm:zod@3';

const Provider = z.object({ provider_id: z.number().int().positive(), provider_name: z.string().min(1) });
const ProvidersResponse = z.object({ results: z.record(z.object({ flatrate: z.array(Provider).optional() })).optional() });

/** Same bounded dispatcher as catalogue updates; daily cache and leases live in PostgreSQL. */
export async function checkStreamingArrivals(client: SupabaseClient, token: string) {
  const { data: batch, error } = await client.rpc('claim_streaming_arrivals', { _limit: 30 });
  if (error) throw error;
  let notifications = 0;
  const failures: string[] = [];
  for (const title of batch || []) {
    try {
      const response = await fetch(`https://api.themoviedb.org/3/${title.media_type}/${title.tmdb_id}/watch/providers`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const wait = Number(response.headers.get('retry-after'));
        if (response.status === 429) await new Promise(resolve => setTimeout(resolve, Math.min(Number.isFinite(wait) && wait > 0 ? wait : 2, 10) * 1000));
        throw new Error(`TMDB ${response.status}`);
      }
      const parsed = ProvidersResponse.parse(await response.json());
      const providers = parsed.results?.BR?.flatrate || [];
      const completed = await client.rpc('complete_streaming_arrivals', { _media_type: title.media_type, _tmdb_id: title.tmdb_id, _lease_token: title.lease_token, _providers: providers });
      if (completed.error) throw completed.error;
      notifications += completed.data || 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Streaming check failed';
      failures.push(`${title.media_type}-${title.tmdb_id}`);
      const release = await client.from('title_provider_snapshot').update({ lease_until: null, lease_token: null, next_attempt: new Date(Date.now() + 6 * 60 * 60_000).toISOString(), last_error: message.slice(0,500) }).eq('media_type',title.media_type).eq('tmdb_id',title.tmdb_id).eq('lease_token',title.lease_token);
      if (release.error) console.error('Unable to release streaming lease:', release.error.message);
    }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  return { checked: batch?.length || 0, notifications, failures, hasMore: batch?.length === 30 };
}