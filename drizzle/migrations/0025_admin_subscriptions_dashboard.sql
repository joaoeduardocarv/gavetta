CREATE OR REPLACE FUNCTION public.admin_billing_metrics()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_month timestamptz := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo';
  v_active_30d bigint;
  v_result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;

  SELECT count(DISTINCT user_id) INTO v_active_30d FROM (
    SELECT user_id, created_at FROM public.user_drawer_assignments
    UNION ALL SELECT user_id, created_at FROM public.episode_ratings
    UNION ALL SELECT user_id, watched_at FROM public.watched_episodes
    UNION ALL SELECT user_id, created_at FROM public.user_custom_drawers
    UNION ALL SELECT user_id, created_at FROM public.shared_drawer_members
    UNION ALL SELECT requester_id, created_at FROM public.friendships
    UNION ALL SELECT sender_id, created_at FROM public.recommendations
    UNION ALL SELECT user_id, created_at FROM public.import_jobs
    UNION ALL SELECT user_id, created_at FROM public.feature_events
  ) e WHERE created_at > now() - interval '30 days';

  WITH active AS (
    SELECT * FROM public.subscriptions s
    WHERE s.status = 'active'
       OR (s.status = 'past_due' AND s.current_period_end + interval '3 days' > now())
       OR (s.status = 'canceled' AND s.current_period_end > now())
  ),
  paid AS (
    SELECT DISTINCT ON (coalesce(payload->'payment'->>'id', provider_event_id))
      (payload->'payment'->>'value')::numeric AS value
    FROM public.billing_events
    WHERE event_type IN ('PAYMENT_CONFIRMED','PAYMENT_RECEIVED') AND created_at >= v_month AND error IS NULL
  ),
  refunds AS (
    SELECT DISTINCT ON (coalesce(payload->'payment'->>'id', provider_event_id))
      (payload->'payment'->>'value')::numeric AS value
    FROM public.billing_events WHERE event_type = 'PAYMENT_REFUNDED' AND created_at >= v_month
  ),
  churned AS (
    SELECT count(*) AS n FROM public.subscriptions
    WHERE status IN ('canceled','expired','refunded') AND first_paid_at IS NOT NULL AND updated_at >= v_month
  ),
  funnel_raw AS (
    SELECT feature, coalesce(metadata->>'label', metadata->>'feature') AS label, user_id
    FROM public.feature_events
    WHERE feature IN ('paywall_view','checkout_start','checkout_success') AND created_at >= v_month
  ),
  weeks AS (
    SELECT w::date AS week, (w + interval '7 days') AS week_end
    FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
  ),
  mrr_weeks AS (
    SELECT wk.week,
      coalesce(sum(CASE WHEN s.plan = 'yearly' THEN 59.90/12 ELSE 7.90 END), 0)::numeric(12,2) AS mrr,
      count(s.id) AS subscribers
    FROM weeks wk
    LEFT JOIN public.subscriptions s
      ON s.first_paid_at IS NOT NULL AND s.first_paid_at < wk.week_end
     AND s.status <> 'pending'
     AND (s.status = 'active' OR coalesce(s.current_period_end, wk.week_end) >= least(wk.week_end, now()))
    GROUP BY wk.week
  )
  SELECT jsonb_build_object(
    'active_total', (SELECT count(*) FROM active),
    'active_monthly', (SELECT count(*) FROM active WHERE plan = 'monthly'),
    'active_yearly', (SELECT count(*) FROM active WHERE plan = 'yearly'),
    'mrr', (SELECT coalesce(sum(CASE WHEN plan = 'yearly' THEN 59.90/12 ELSE 7.90 END), 0)::numeric(12,2) FROM active WHERE NOT cancel_at_period_end),
    'revenue_month', (SELECT coalesce(sum(value), 0) FROM paid),
    'payments_month', (SELECT count(*) FROM paid),
    'active_30d', v_active_30d,
    'churned_month', (SELECT n FROM churned),
    'churn_base', (SELECT count(*) FROM active) + (SELECT n FROM churned),
    'refunds_month', (SELECT count(*) FROM refunds),
    'refunds_value_month', (SELECT coalesce(sum(value), 0) FROM refunds),
    'grants_active', (SELECT count(*) FROM public.premium_grants WHERE expires_at IS NULL OR expires_at > now()),
    'funnel', jsonb_build_object(
      'paywall_view', (SELECT count(DISTINCT user_id) FROM funnel_raw WHERE feature = 'paywall_view'),
      'checkout_start', (SELECT count(DISTINCT user_id) FROM funnel_raw WHERE feature = 'checkout_start'),
      'checkout_success', (SELECT count(DISTINCT user_id) FROM funnel_raw WHERE feature = 'checkout_success'),
      'by_feature', (SELECT coalesce(jsonb_agg(jsonb_build_object('feature', label, 'views', n, 'users', u) ORDER BY n DESC), '[]'::jsonb)
        FROM (SELECT coalesce(label, 'outro') AS label, count(*) AS n, count(DISTINCT user_id) AS u FROM funnel_raw WHERE feature = 'paywall_view' GROUP BY 1) x)
    ),
    'mrr_weekly', (SELECT coalesce(jsonb_agg(jsonb_build_object('week', week, 'mrr', mrr, 'subscribers', subscribers) ORDER BY week), '[]'::jsonb) FROM mrr_weeks),
    'errors', (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC), '[]'::jsonb) FROM (
      SELECT id, provider, provider_event_id, event_type, error, created_at, processed_at, payload
      FROM public.billing_events WHERE error IS NOT NULL ORDER BY created_at DESC LIMIT 30) e)
  ) INTO v_result;
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_subscription_list(_query text DEFAULT NULL, _limit integer DEFAULT 200)
RETURNS TABLE(id uuid, user_id uuid, handle text, username text, avatar_url text, plan text, payment_method text, status text,
  current_period_start timestamptz, current_period_end timestamptz, cancel_at_period_end boolean, first_paid_at timestamptz,
  created_at timestamptz, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN QUERY
  SELECT s.id, s.user_id, p.handle, p.username, p.avatar_url, s.plan, s.payment_method, s.status,
    s.current_period_start, s.current_period_end, s.cancel_at_period_end, s.first_paid_at, s.created_at, s.updated_at
  FROM public.subscriptions s LEFT JOIN public.profiles p ON p.id = s.user_id
  WHERE _query IS NULL OR _query = '' OR p.handle ILIKE '%' || _query || '%' OR p.username ILIKE '%' || _query || '%' OR s.user_id::text = _query
  ORDER BY s.updated_at DESC
  LIMIT least(greatest(coalesce(_limit, 200), 1), 1000);
END $$;

REVOKE EXECUTE ON FUNCTION public.admin_billing_metrics() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.admin_subscription_list(text, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_billing_metrics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_subscription_list(text, integer) TO authenticated;