ALTER TABLE public.user_custom_drawers ADD COLUMN source_curated_drawer_id uuid REFERENCES public.curated_drawers(id);
CREATE INDEX user_custom_drawers_curated_idx ON public.user_custom_drawers(user_id, source_curated_drawer_id);
CREATE OR REPLACE FUNCTION public.copy_curated_drawer(_drawer_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_new uuid; v_name text; v_item record;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Não autenticado' USING ERRCODE='42501'; END IF;
  IF NOT public.is_premium(v_user) AND NOT public.has_role(v_user,'admin') THEN
    RAISE EXCEPTION 'Recurso do Gavetta+' USING ERRCODE='42501';
  END IF;
  SELECT name INTO v_name FROM public.curated_drawers WHERE id=_drawer_id AND is_published;
  IF NOT FOUND THEN RAISE EXCEPTION 'Coleção indisponível'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text || ':' || _drawer_id::text,0));
  SELECT id INTO v_new FROM public.user_custom_drawers WHERE user_id=v_user AND source_curated_drawer_id=_drawer_id LIMIT 1;
  IF FOUND THEN RETURN v_new; END IF;
  INSERT INTO public.user_custom_drawers(user_id,name,icon,source_curated_drawer_id)
  VALUES(v_user,v_name,'folder',_drawer_id) RETURNING id INTO v_new;
  FOR v_item IN SELECT * FROM public.curated_drawer_items WHERE drawer_id=_drawer_id ORDER BY position,id LOOP
    INSERT INTO public.user_drawer_assignments(user_id,drawer_id,production_id,production_type,production_data,position)
    VALUES(v_user,v_new::text,v_item.media_type||'-'||v_item.tmdb_id::text,v_item.media_type,
      jsonb_build_object('id',v_item.media_type||'-'||v_item.tmdb_id::text,'title',v_item.title,
        'type',v_item.media_type,'posterUrl',v_item.poster_url,'genres','[]'::jsonb,'releaseDate','','synopsis',''),v_item.position);
  END LOOP;
  RETURN v_new;
END $$;
REVOKE EXECUTE ON FUNCTION public.copy_curated_drawer(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.copy_curated_drawer(uuid) TO authenticated,service_role;