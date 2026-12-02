import { assertEquals } from 'https://deno.land/std@0.168.0/testing/asserts.ts';
import { checkStreamingArrivals } from './streamingArrivals.ts';

function fixture() {
  const completions: Record<string, unknown>[] = [];
  const writes: Record<string, unknown>[] = [];
  const client = {
    rpc: (name: string, args: Record<string, unknown>) => Promise.resolve(name === 'claim_streaming_arrivals'
      ? { data: [{ media_type: 'movie', tmdb_id: 550, lease_token: 'lease' }], error: null }
      : (completions.push(args), { data: 1, error: null })),
    from: () => ({ update: (data: Record<string, unknown>) => {
      writes.push(data);
      const query = { eq: () => query, then: (resolve: (value: unknown) => void) => resolve({ error: null }) };
      return query;
    } }),
  };
  return { client, completions, writes };
}

Deno.test('daily streaming batch fetches each claimed title once and delivers only flatrate IDs', async () => {
  const f = fixture();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => { calls++; return Promise.resolve(Response.json({ results: { BR: {
    flatrate: [{ provider_id: 8, provider_name: 'Netflix' }], rent: [{ provider_id: 119, provider_name: 'Prime Video' }],
  } } })); }) as typeof fetch;
  try {
    const result = await checkStreamingArrivals(f.client as never, 'test-token');
    assertEquals(calls, 1);
    assertEquals(f.completions[0]._providers, [{ provider_id: 8, provider_name: 'Netflix' }]);
    assertEquals(result.notifications, 1);
    assertEquals(f.writes[0].watch_providers, { flatrate: [{ provider_id: 8, provider_name: 'Netflix' }], rent: [{ provider_id: 119, provider_name: 'Prime Video' }] });
  } finally { globalThis.fetch = original; }
});

Deno.test('TMDB failure never replaces the successful snapshot and releases the lease for retry', async () => {
  const f = fixture();
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(new Response('Unavailable', { status: 503 }))) as typeof fetch;
  try {
    const result = await checkStreamingArrivals(f.client as never, 'test-token');
    assertEquals(f.completions.length, 0);
    assertEquals(result.failures, ['movie-550']);
    assertEquals(f.writes[0].lease_token, null);
    assertEquals(f.writes[0].last_error, 'TMDB 503');
  } finally { globalThis.fetch = original; }
});

Deno.test('malformed TMDB response cannot become an empty availability snapshot', async () => {
  const f = fixture();
  const original = globalThis.fetch;
  globalThis.fetch = (() => Promise.resolve(Response.json({ error: 'missing results' }))) as typeof fetch;
  try {
    await checkStreamingArrivals(f.client as never, 'test-token');
    assertEquals(f.completions.length, 0);
    assertEquals('watch_providers' in f.writes[0], false);
  } finally { globalThis.fetch = original; }
});