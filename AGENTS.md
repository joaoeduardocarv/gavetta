# Architecture Rules

- Other-user premium badges use a visibility-scoped batch RPC returning only user ID and premium boolean; payment records never enter public-profile or feed queries.
- Profile themes use next-themes data attributes and semantic CSS variables, with a server trigger enforcing premium-only palettes and a global sync falling back after entitlement loss.
- Ad slots remain absent until a provider supplies an ad and always fail closed for premium or loading status; upsell links appear only alongside rendered ads.

- New drawer assignments are positioned at `0` by the database trigger, which shifts existing items while preserving their relative order, so every write path stays consistent.
- Moving a fully watched series to `watched` reuses its episode-derived rating; incomplete or unrated series keep the mandatory rating dialog to avoid duplicate input.
- Activity interactions are keyed to drawer-assignment IDs and restricted to accepted friends, so likes, comments, and their notifications follow feed visibility.
- Social notifications are created atomically by source-event triggers and carry exact event IDs; client paths write only the source event to avoid spoofing and duplicates.
- The notification inbox separates paginated history, unread count, pending actions, grouping and destination resolution so reading does not dismiss decisions.
- Catalogue delivery uses service-only leased batches and a successful-delivery snapshot independent of title enrichment, so retries retain changes and scale beyond assignment query limits.
- The admin area (/admin/*) is its own sidebar app shell; every admin read/action goes through has_role-checked SECURITY DEFINER RPCs so nothing relies on client-side checks.
- Marketing campaigns store nullable metrics and overlapping date ranges; historical scenarios group by channel, objective and measured result, using only paired spend/results, never causal MMM claims or allocation of lifetime totals to individual weeks.
- Signup UTM attribution is first-touch (30 days) and stored server-side only for accounts created in the last 48h, so existing users are never credited to later campaigns.
- Meu Oscar 2027 is in private development: its tables allow only admins (RLS via has_role) and its UI lives under /admin/oscar, so nothing leaks to regular users before launch.
- Status do Gavetta+ só é alterado por edge functions com service role a partir de webhooks do gateway; o cliente apenas lê, e toda checagem de acesso usa is_premium().
- Asaas billing webhooks validate `asaas-access-token` against `ASAAS_WEBHOOK_TOKEN`, deduplicate by `provider_event_id` in `billing_events`, always respond 200 while logging errors, and are backed by the daily `billing-reconcile` cron job.
- Personal streaming selection is free; premium filters match BR flatrate provider IDs only, never rental/purchase offers. Streaming arrivals reuse the catalogue dispatcher with canonical title IDs, daily BR snapshots and leases; atomic completion groups exact title/provider destinations per user/day and skips the initial baseline. Keep streaming_alerts_eligible's rollout condition synchronized with GAVETTA_PLUS_ENABLED when launching publicly.

- Subscription management uses authenticated server actions, a shared operation lease and period-specific provider references to avoid duplicate renewal/reactivation charges; cancellation preserves paid access and refunds are server-checked against the first payment.
- Any future account-deletion endpoint must call cancelSubscriptionsBeforeDeletion and abort on provider failure before deleting user data, so removing an account never leaves recurring charges behind.
- Renewal emails use the managed server-only template helper per subscription/payment event, never a generic browser-accessible send endpoint, so recipients and deduplication stay trusted.
- Admin subscription metrics count only paid subscriptions (courtesy grants shown separately) and the paywall funnel reads feature_events, so PremiumGate also records paywall_view server-side.

- Billing provider responses must never be logged verbatim; persisted webhook payloads use an operational-field allowlist to exclude customer identity and card data.
- Premium launch regression tests execute the deployed SQL functions in isolated PostgreSQL and real webhook entrypoints with only network/database boundaries replaced.

- Import quota consumption uses a service-only SQL reservation with a per-user transaction lock, so concurrent requests cannot bypass the monthly limit.
- Server-side fetches of user-supplied URLs go through `_shared/safeFetch.ts` (public http(s) only, redirects re-validated) to prevent SSRF.
- Handle-based login runs in the `login-by-handle` edge function; account e-mails are never returned to the browser.
- Curated collections ("Coleções Gavetta") are readable by every signed-in user; following (`curated_drawer_follows`) and progress (computed client-side from the user's Assistidos) are free, while copying through `copy_curated_drawer` stays Gavetta+ with server entitlement checks and a per-user/collection transaction lock; drawer context refreshes after copying to avoid duplicates and stale lists.
- Custom drawer creation is premium-only through RLS using `is_premium`; existing custom drawers and accepted shared drawers stay accessible after entitlement loss so previously saved data is preserved.
- Custom drawers carry `visibility` (`private` | `friends` | `public`, default `friends`) and an immutable random `public_slug`; a trigger requires Gavetta+ to make a drawer public, and assignment SELECT policies hide items of `private` drawers from friends and non-public drawers from public-profile visitors.
- Drawer pages (`/g/:slug`) read only through the `get_drawer_page` SECURITY DEFINER RPC, which checks visibility/friendship/membership and returns catalogue fields only (never ratings, comments or contact data).
- Inviting editors to a drawer requires Gavetta+ (trigger on `shared_drawer_members`), capped at 10 pending/accepted members; invited members may be free users and edit open drawers through the existing member policies.
- Drawer social (Fase 2): `drawer_likes` and `drawer_follows` are free for any signed-in user, only on drawers they can view (`can_view_custom_drawer`) and never on their own; `/explorar` lists public drawers through `explore_public_drawers` (3+ items, not `hidden_from_explore`, owner not in `account_blocks`). Only admins change `hidden_from_explore`, via `admin_set_drawer_hidden`; a trigger blocks clients from setting it. New-title alerts (`drawer_new_title`, preference `followed_updates`) are Gavetta+ only and are written by triggers on `curated_drawer_items` and `user_drawer_assignments`, throttled to one per follower per drawer every 6 hours.
- The Gavettas screen (`/`) has three tabs driven by `?aba=` (`minhas` default, `seguindo`, `explorar`; see `src/lib/drawersTab.ts`). `/explorar` only redirects to `/?aba=explorar`. Explore content lives in `src/components/ExploreContent.tsx`; new entry points to Explore or Following must link to these tabs, not to new pages, so the bottom-nav "Gavettas" item stays the single home for drawers.
- Magic drawer discovery uses dedicated premium-checked TMDB actions; its entry and dialog follow the existing Gavetta+ rollout gate, never enabling the global launch implicitly.

- Launch marketing and the premium experience share GAVETTA_PLUS_ENABLED; shared benefit copy lives in premiumCopy. The full experience may be reviewed in preview before publication, but commercial launch still requires the production checklist and production billing connection.
