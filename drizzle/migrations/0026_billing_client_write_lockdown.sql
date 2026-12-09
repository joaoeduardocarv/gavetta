REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.subscriptions, public.billing_events, public.premium_grants FROM anon, authenticated;
REVOKE SELECT ON public.billing_events, public.premium_grants FROM anon, authenticated;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions, public.billing_events, public.premium_grants TO service_role;