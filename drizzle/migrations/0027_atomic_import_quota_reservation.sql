CREATE OR REPLACE FUNCTION public.reserve_import_usage(_user_id uuid, _kind text, _source_url text DEFAULT NULL, _enforce boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_used integer; v_premium boolean; v_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'; v_reset timestamptz; BEGIN
IF _user_id IS NULL OR _kind NOT IN ('text','podcast') OR length(coalesce(_source_url,'')) > 2000 THEN RAISE EXCEPTION 'Invalid import input'; END IF;
v_reset := v_start + interval '1 month';
PERFORM pg_advisory_xact_lock(hashtextextended(_user_id::text, 0));
v_premium := public.is_premium(_user_id);
SELECT count(*)::int INTO v_used FROM public.import_usage WHERE user_id = _user_id AND created_at >= v_start AND created_at < v_reset;
IF _enforce AND NOT v_premium THEN
IF _kind = 'podcast' THEN RETURN jsonb_build_object('allowed',false,'code','PODCAST_PREMIUM_ONLY'); END IF;
IF v_used >= 5 THEN RETURN jsonb_build_object('allowed',false,'code','IMPORT_QUOTA','used',v_used,'limit',5,'resets_at',v_reset); END IF;
END IF;
INSERT INTO public.import_usage(user_id,kind,source_url) VALUES (_user_id,_kind,_source_url);
RETURN jsonb_build_object('allowed',true,'used',v_used+1,'limit',5,'resets_at',v_reset);
END; $$;
REVOKE ALL ON FUNCTION public.reserve_import_usage(uuid,text,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_import_usage(uuid,text,text,boolean) TO service_role;