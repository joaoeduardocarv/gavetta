CREATE TABLE public.user_streaming_services (
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 provider_id integer NOT NULL CHECK (provider_id > 0),
 provider_name text NOT NULL,
 PRIMARY KEY(user_id,provider_id)
);
GRANT SELECT, INSERT, DELETE ON public.user_streaming_services TO authenticated;
GRANT ALL ON public.user_streaming_services TO service_role;
ALTER TABLE public.user_streaming_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_streaming_read ON public.user_streaming_services FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY own_streaming_insert ON public.user_streaming_services FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid());
CREATE POLICY own_streaming_delete ON public.user_streaming_services FOR DELETE TO authenticated USING(user_id=auth.uid());
ALTER TABLE public.notification_preferences ADD COLUMN streaming_arrivals boolean NOT NULL DEFAULT true;
CREATE TABLE public.title_provider_snapshot (
 media_type text NOT NULL CHECK(media_type IN ('movie','tv')),
 tmdb_id integer NOT NULL CHECK(tmdb_id>0),
 providers jsonb,
 checked_at timestamptz,
 lease_until timestamptz,
 lease_token uuid,
 next_attempt timestamptz NOT NULL DEFAULT now(),
 last_error text,
 PRIMARY KEY(media_type,tmdb_id)
);
GRANT ALL ON public.title_provider_snapshot TO service_role;
ALTER TABLE public.title_provider_snapshot ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.streaming_title_id(_id text) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN regexp_replace(_id,'^(tmdb-)?(movie|tv)-','') ~ '^[0-9]{1,9}$' THEN regexp_replace(_id,'^(tmdb-)?(movie|tv)-','')::integer ELSE NULL END
$$;
REVOKE ALL ON FUNCTION public.streaming_title_id(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.streaming_title_id(text) TO service_role;
CREATE FUNCTION public.streaming_alerts_eligible(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.is_premium(_user_id) AND (false OR public.has_role(_user_id,'admin'))
$$;
REVOKE ALL ON FUNCTION public.streaming_alerts_eligible(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.streaming_alerts_eligible(uuid) TO service_role;
CREATE FUNCTION public.claim_streaming_arrivals(_limit integer DEFAULT 30)
 RETURNS SETOF public.title_provider_snapshot LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.title_provider_snapshot(media_type,tmdb_id)
 SELECT DISTINCT CASE WHEN a.production_type='movie' THEN 'movie' ELSE 'tv' END,public.streaming_title_id(a.production_id)
 FROM public.user_drawer_assignments a
 WHERE a.drawer_id='to-watch' AND public.streaming_alerts_eligible(a.user_id)
 AND public.streaming_title_id(a.production_id)>0
 AND EXISTS(SELECT 1 FROM public.user_streaming_services s WHERE s.user_id=a.user_id)
 ON CONFLICT DO NOTHING;
 RETURN QUERY
 WITH due AS (
 SELECT s.media_type,s.tmdb_id FROM public.title_provider_snapshot s
 WHERE (s.checked_at IS NULL OR s.checked_at < (date_trunc('day',now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'))
 AND s.next_attempt<=now() AND (s.lease_until IS NULL OR s.lease_until<now())
 AND EXISTS(SELECT 1 FROM public.user_drawer_assignments a WHERE a.drawer_id='to-watch'
 AND public.streaming_title_id(a.production_id)=s.tmdb_id AND (CASE WHEN a.production_type='movie' THEN 'movie' ELSE 'tv' END)=s.media_type
 AND public.streaming_alerts_eligible(a.user_id) AND EXISTS(SELECT 1 FROM public.user_streaming_services us WHERE us.user_id=a.user_id))
 ORDER BY s.checked_at NULLS FIRST,s.media_type,s.tmdb_id FOR UPDATE OF s SKIP LOCKED LIMIT greatest(1,least(_limit,30))
 ) UPDATE public.title_provider_snapshot s SET lease_until=now()+interval '10 minutes',lease_token=gen_random_uuid()
 FROM due WHERE s.media_type=due.media_type AND s.tmdb_id=due.tmdb_id RETURNING s.*;
END $$;
REVOKE ALL ON FUNCTION public.claim_streaming_arrivals(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_streaming_arrivals(integer) TO service_role;
CREATE FUNCTION public.complete_streaming_arrivals(_media_type text,_tmdb_id integer,_lease_token uuid,_providers jsonb)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_providers jsonb; recipient record; incoming jsonb; existing jsonb; merged jsonb; notice_id uuid; heading text; body text; title_count integer; created integer:=0;
 event_key_value text:='streaming-arrivals:'||(now() AT TIME ZONE 'America/Sao_Paulo')::date::text;
BEGIN
 IF jsonb_typeof(_providers)<>'array' THEN RAISE EXCEPTION 'Invalid providers'; END IF;
 SELECT providers INTO old_providers FROM public.title_provider_snapshot WHERE media_type=_media_type AND tmdb_id=_tmdb_id AND lease_token=_lease_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lease expired'; END IF;
 IF old_providers IS NOT NULL THEN
 FOR recipient IN
 SELECT DISTINCT a.user_id,a.production_id,coalesce(a.production_data->>'title',a.production_data->>'name','Título') AS title
 FROM public.user_drawer_assignments a LEFT JOIN public.notification_preferences p ON p.user_id=a.user_id
 WHERE a.drawer_id='to-watch' AND public.streaming_title_id(a.production_id)=_tmdb_id
 AND (CASE WHEN a.production_type='movie' THEN 'movie' ELSE 'tv' END)=_media_type
 AND public.streaming_alerts_eligible(a.user_id) AND coalesce(p.streaming_arrivals,true) AND coalesce(p.streaming_changes,true)
 LOOP
 SELECT jsonb_agg(jsonb_build_object('production_id',recipient.production_id,'title',recipient.title,'provider_id',(p->>'provider_id')::integer,'provider_name',p->>'provider_name')) INTO incoming
 FROM jsonb_array_elements(_providers) p
 WHERE EXISTS(SELECT 1 FROM public.user_streaming_services us WHERE us.user_id=recipient.user_id AND us.provider_id=(p->>'provider_id')::integer)
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(old_providers) o WHERE o->>'provider_id'=p->>'provider_id');
 IF incoming IS NULL THEN CONTINUE; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(recipient.user_id::text||event_key_value,0));
 SELECT id,coalesce(context->'arrivals','[]'::jsonb) INTO notice_id,existing FROM public.notifications WHERE user_id=recipient.user_id AND event_key=event_key_value FOR UPDATE;
 SELECT jsonb_agg(item ORDER BY item->>'title',item->>'provider_name') INTO merged FROM (SELECT DISTINCT item FROM jsonb_array_elements(coalesce(existing,'[]'::jsonb)||incoming) item) d;
 SELECT count(DISTINCT item->>'production_id'),string_agg((item->>'title')||' chegou na '||(item->>'provider_name'),E'\n' ORDER BY item->>'title') INTO title_count,body FROM jsonb_array_elements(merged) item;
 heading:=CASE WHEN title_count=1 THEN (merged->0->>'title')||' chegou na '||(merged->0->>'provider_name') ELSE title_count||' títulos chegaram nos seus streamings' END;
 IF notice_id IS NULL THEN
 INSERT INTO public.notifications(user_id,type,title,message,related_content_id,event_key,context)
 VALUES(recipient.user_id,'streaming_change',heading,body,merged->0->>'production_id',event_key_value,jsonb_build_object('arrivals',merged));
 created:=created+1;
 ELSE
 UPDATE public.notifications SET title=heading,message=body,context=jsonb_build_object('arrivals',merged),is_read=false,created_at=now() WHERE id=notice_id;
 END IF;
 notice_id:=NULL; existing:=NULL;
 END LOOP;
 END IF;
 UPDATE public.title_provider_snapshot SET providers=_providers,checked_at=now(),lease_until=NULL,lease_token=NULL,next_attempt=now(),last_error=NULL WHERE media_type=_media_type AND tmdb_id=_tmdb_id;
 RETURN created;
END $$;
REVOKE ALL ON FUNCTION public.complete_streaming_arrivals(text,integer,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_streaming_arrivals(text,integer,uuid,jsonb) TO service_role;