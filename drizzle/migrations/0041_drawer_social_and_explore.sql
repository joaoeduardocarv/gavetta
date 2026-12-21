-- Gavettas, Fase 2: curtir e seguir gavetas de outros usuários, Explorar,
-- moderação do Explorar e avisos de título novo (Gavetta+).
--
-- Regras de negócio (aprovadas):
--   * Curtir e seguir gavetas é grátis, desde que você possa ver a gaveta
--     (pública; de amigos, se for amigo; ou onde você é convidado). Não se
--     curte nem se segue a própria gaveta.
--   * Explorar mostra só gavetas públicas com pelo menos 3 títulos, de contas
--     não bloqueadas e não ocultadas pela moderação (admin).
--   * Avisos de título novo em coleções e gavetas seguidas são Gavetta+ e
--     respeitam a nova preferência "followed_updates". Em gavetas de usuários,
--     no máximo um aviso por gaveta a cada 6 horas (evita enxurrada quando
--     alguém adiciona muitos títulos de uma vez).
--
-- Idempotente. Reversão (manual), na ordem:
--   DROP TRIGGER IF EXISTS curated_drawer_items_notify_followers ON public.curated_drawer_items;
--   DROP TRIGGER IF EXISTS user_drawer_assignments_notify_followers ON public.user_drawer_assignments;
--   DROP FUNCTION IF EXISTS public.notify_collection_followers(), public.notify_drawer_followers();
--   DROP FUNCTION IF EXISTS public.explore_public_drawers(text, integer), public.my_followed_drawers(),
--     public.admin_set_drawer_hidden(uuid, boolean);
--   DROP TABLE IF EXISTS public.drawer_likes, public.drawer_follows;
--   Recriar get_drawer_page, enforce_drawer_visibility_rules e write_event_notification como na 0039/0002.
--   DROP FUNCTION IF EXISTS public.can_view_custom_drawer(uuid, uuid);
--   ALTER TABLE public.user_custom_drawers DROP COLUMN IF EXISTS hidden_from_explore;
--   ALTER TABLE public.notification_preferences DROP COLUMN IF EXISTS followed_updates;
--   (o tipo 'drawer_new_title' pode ficar no CHECK de notifications sem efeito)

-- 1. Quem pode ver uma gaveta personalizada (fonte única da regra) ----------

CREATE OR REPLACE FUNCTION public.can_view_custom_drawer(_drawer_id uuid, _viewer uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_custom_drawers d
    WHERE d.id = _drawer_id
      AND (
        d.visibility = 'public'
        OR (_viewer IS NOT NULL AND (
          d.user_id = _viewer
          OR EXISTS (
            SELECT 1 FROM public.shared_drawer_members m
            WHERE m.drawer_id = d.id AND m.user_id = _viewer AND m.status = 'accepted'
          )
          OR (d.visibility = 'friends' AND EXISTS (
            SELECT 1 FROM public.friendships f
            WHERE f.status = 'accepted'
              AND ((f.requester_id = _viewer AND f.addressee_id = d.user_id)
                OR (f.addressee_id = _viewer AND f.requester_id = d.user_id))
          ))
        ))
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_view_custom_drawer(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_custom_drawer(uuid, uuid) TO authenticated, service_role;

-- 2. Moderação do Explorar ---------------------------------------------------

ALTER TABLE public.user_custom_drawers
  ADD COLUMN IF NOT EXISTS hidden_from_explore boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.enforce_drawer_visibility_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  -- SECURITY INVOKER: current_user é o papel de quem escreve. Só vale para
  -- escritas vindas do app; o backend (service role) e RPCs de admin ficam livres.
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.public_slug IS DISTINCT FROM OLD.public_slug THEN
    RAISE EXCEPTION 'O link da gaveta não pode ser alterado' USING ERRCODE = '42501';
  END IF;

  IF (TG_OP = 'INSERT' AND NEW.hidden_from_explore)
     OR (TG_OP = 'UPDATE' AND NEW.hidden_from_explore IS DISTINCT FROM OLD.hidden_from_explore) THEN
    RAISE EXCEPTION 'Só a moderação do Gavetta altera a exibição no Explorar' USING ERRCODE = '42501';
  END IF;

  IF NEW.visibility = 'public'
     AND (TG_OP = 'INSERT' OR OLD.visibility IS DISTINCT FROM 'public')
     AND NOT public.is_premium(NEW.user_id)
     AND NOT public.has_role(NEW.user_id, 'admin') THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED: Gavettas públicas são exclusivas do Gavetta+'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_drawer_hidden(_drawer_id uuid, _hidden boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  UPDATE public.user_custom_drawers SET hidden_from_explore = coalesce(_hidden, false) WHERE id = _drawer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Gavetta não encontrada';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_drawer_hidden(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_drawer_hidden(uuid, boolean) TO authenticated, service_role;

-- 3. Curtir e seguir gavetas --------------------------------------------------

CREATE TABLE IF NOT EXISTS public.drawer_follows (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  drawer_id uuid NOT NULL REFERENCES public.user_custom_drawers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, drawer_id)
);

CREATE TABLE IF NOT EXISTS public.drawer_likes (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  drawer_id uuid NOT NULL REFERENCES public.user_custom_drawers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, drawer_id)
);

CREATE INDEX IF NOT EXISTS drawer_follows_drawer_id_idx ON public.drawer_follows (drawer_id);
CREATE INDEX IF NOT EXISTS drawer_likes_drawer_id_idx ON public.drawer_likes (drawer_id);

ALTER TABLE public.drawer_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drawer_likes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.drawer_follows, public.drawer_likes FROM anon;
GRANT SELECT, INSERT, DELETE ON public.drawer_follows, public.drawer_likes TO authenticated;
GRANT ALL ON public.drawer_follows, public.drawer_likes TO service_role;

DROP POLICY IF EXISTS "Users read own drawer follows" ON public.drawer_follows;
CREATE POLICY "Users read own drawer follows" ON public.drawer_follows
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users follow drawers they can see" ON public.drawer_follows;
CREATE POLICY "Users follow drawers they can see" ON public.drawer_follows
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.can_view_custom_drawer(drawer_follows.drawer_id, (SELECT auth.uid()))
    AND NOT EXISTS (SELECT 1 FROM public.user_custom_drawers d WHERE d.id = drawer_follows.drawer_id AND d.user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Users unfollow drawers" ON public.drawer_follows;
CREATE POLICY "Users unfollow drawers" ON public.drawer_follows
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users read own drawer likes" ON public.drawer_likes;
CREATE POLICY "Users read own drawer likes" ON public.drawer_likes
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users like drawers they can see" ON public.drawer_likes;
CREATE POLICY "Users like drawers they can see" ON public.drawer_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.can_view_custom_drawer(drawer_likes.drawer_id, (SELECT auth.uid()))
    AND NOT EXISTS (SELECT 1 FROM public.user_custom_drawers d WHERE d.id = drawer_likes.drawer_id AND d.user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Users unlike drawers" ON public.drawer_likes;
CREATE POLICY "Users unlike drawers" ON public.drawer_likes
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- 4. Página da gaveta: agora com curtidas, seguidores e moderação ------------

CREATE OR REPLACE FUNCTION public.get_drawer_page(_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_drawer public.user_custom_drawers%ROWTYPE;
  v_is_owner boolean;
  v_is_member boolean := false;
  v_is_admin boolean := false;
  v_items jsonb;
  v_owner jsonb;
BEGIN
  IF _slug IS NULL OR _slug !~ '^[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_drawer FROM public.user_custom_drawers WHERE public_slug = _slug;
  IF NOT FOUND OR NOT public.can_view_custom_drawer(v_drawer.id, v_viewer) THEN
    RETURN NULL;
  END IF;

  v_is_owner := v_viewer IS NOT NULL AND v_viewer = v_drawer.user_id;
  IF v_viewer IS NOT NULL THEN
    v_is_member := EXISTS (
      SELECT 1 FROM public.shared_drawer_members m
      WHERE m.drawer_id = v_drawer.id AND m.user_id = v_viewer AND m.status = 'accepted'
    );
    v_is_admin := public.has_role(v_viewer, 'admin');
  END IF;

  SELECT jsonb_build_object('username', p.username, 'handle', p.handle, 'avatar_url', p.avatar_url)
    INTO v_owner
  FROM public.profiles p WHERE p.id = v_drawer.user_id;

  SELECT coalesce(jsonb_agg(item ORDER BY pos, created_at DESC), '[]'::jsonb) INTO v_items
  FROM (
    SELECT
      a.position AS pos,
      a.created_at,
      jsonb_build_object(
        'production_id', a.production_id,
        'production_type', a.production_type,
        'title', a.production_data->>'title',
        'poster_url', a.production_data->>'posterUrl',
        'release_date', a.production_data->>'releaseDate',
        'type', a.production_data->>'type',
        'genres', CASE WHEN jsonb_typeof(a.production_data->'genres') = 'array'
                       THEN a.production_data->'genres' ELSE '[]'::jsonb END
      ) AS item
    FROM public.user_drawer_assignments a
    WHERE a.user_id = v_drawer.user_id AND a.drawer_id = v_drawer.id::text
    ORDER BY a.position, a.created_at DESC
    LIMIT 500
  ) s;

  RETURN jsonb_build_object(
    'id', v_drawer.id,
    'slug', v_drawer.public_slug,
    'name', v_drawer.name,
    'icon', v_drawer.icon,
    'visibility', v_drawer.visibility,
    'owner', v_owner,
    'is_owner', v_is_owner,
    'is_member', v_is_member,
    'can_edit', v_is_owner OR (v_is_member AND v_drawer.shared_permission = 'open'),
    'like_count', (SELECT count(*) FROM public.drawer_likes l WHERE l.drawer_id = v_drawer.id),
    'follow_count', (SELECT count(*) FROM public.drawer_follows f WHERE f.drawer_id = v_drawer.id),
    'liked', v_viewer IS NOT NULL AND EXISTS (SELECT 1 FROM public.drawer_likes l WHERE l.drawer_id = v_drawer.id AND l.user_id = v_viewer),
    'following', v_viewer IS NOT NULL AND EXISTS (SELECT 1 FROM public.drawer_follows f WHERE f.drawer_id = v_drawer.id AND f.user_id = v_viewer),
    'viewer_is_admin', v_is_admin,
    'hidden_from_explore', CASE WHEN v_is_owner OR v_is_admin THEN v_drawer.hidden_from_explore ELSE NULL END,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_drawer_page(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_drawer_page(text) TO anon, authenticated, service_role;

-- 5. Explorar ----------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.explore_public_drawers(_sort text DEFAULT 'popular', _limit integer DEFAULT 24)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH base AS (
    SELECT
      d.id, d.public_slug, d.name, d.user_id, d.created_at,
      (SELECT count(*) FROM public.user_drawer_assignments a WHERE a.user_id = d.user_id AND a.drawer_id = d.id::text) AS item_count,
      (SELECT count(*) FROM public.drawer_likes l WHERE l.drawer_id = d.id) AS like_count,
      (SELECT count(*) FROM public.drawer_follows f WHERE f.drawer_id = d.id) AS follow_count,
      (SELECT max(a.created_at) FROM public.user_drawer_assignments a WHERE a.user_id = d.user_id AND a.drawer_id = d.id::text) AS last_added_at
    FROM public.user_custom_drawers d
    WHERE d.visibility = 'public'
      AND NOT d.hidden_from_explore
      AND NOT EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.user_id = d.user_id)
  ),
  ranked AS (
    SELECT * FROM base
    WHERE item_count >= 3
    ORDER BY
      CASE WHEN _sort = 'recent' THEN extract(epoch FROM last_added_at) ELSE like_count + 2 * follow_count END DESC NULLS LAST,
      last_added_at DESC NULLS LAST,
      id
    LIMIT greatest(1, least(coalesce(_limit, 24), 50))
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'slug', r.public_slug,
    'name', r.name,
    'owner', (SELECT jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url) FROM public.profiles p WHERE p.id = r.user_id),
    'item_count', r.item_count,
    'like_count', r.like_count,
    'follow_count', r.follow_count,
    'is_owner', r.user_id = auth.uid(),
    'liked', EXISTS (SELECT 1 FROM public.drawer_likes l WHERE l.drawer_id = r.id AND l.user_id = auth.uid()),
    'following', EXISTS (SELECT 1 FROM public.drawer_follows f WHERE f.drawer_id = r.id AND f.user_id = auth.uid()),
    'posters', (
      SELECT coalesce(jsonb_agg(p.poster), '[]'::jsonb) FROM (
        SELECT a.production_data->>'posterUrl' AS poster
        FROM public.user_drawer_assignments a
        WHERE a.user_id = r.user_id AND a.drawer_id = r.id::text
          AND a.production_data->>'posterUrl' LIKE 'https://%'
        ORDER BY a.position, a.created_at DESC
        LIMIT 4
      ) p
    )
  )), '[]'::jsonb)
  FROM ranked r;
$$;

REVOKE ALL ON FUNCTION public.explore_public_drawers(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.explore_public_drawers(text, integer) TO authenticated, service_role;

-- Gavetas que o usuário segue e ainda pode ver (para "Seguindo" e o progresso).
CREATE OR REPLACE FUNCTION public.my_followed_drawers()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'slug', d.public_slug,
    'name', d.name,
    'owner', (SELECT jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url) FROM public.profiles p WHERE p.id = d.user_id),
    'items', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'production_id', a.production_id,
        'poster_url', a.production_data->>'posterUrl'
      ) ORDER BY a.position, a.created_at DESC), '[]'::jsonb)
      FROM (
        SELECT * FROM public.user_drawer_assignments a
        WHERE a.user_id = d.user_id AND a.drawer_id = d.id::text
        ORDER BY a.position, a.created_at DESC
        LIMIT 500
      ) a
    )
  ) ORDER BY f.created_at DESC), '[]'::jsonb)
  FROM public.drawer_follows f
  JOIN public.user_custom_drawers d ON d.id = f.drawer_id
  WHERE f.user_id = auth.uid()
    AND public.can_view_custom_drawer(d.id, auth.uid());
$$;

REVOKE ALL ON FUNCTION public.my_followed_drawers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_followed_drawers() TO authenticated, service_role;

-- 6. Avisos de título novo (Gavetta+) ----------------------------------------

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS followed_updates boolean NOT NULL DEFAULT true;

-- Acrescenta 'drawer_new_title' aos tipos aceitos, preservando os existentes.
DO $$
DECLARE
  v_def text;
  v_types text[];
BEGIN
  SELECT pg_get_constraintdef(oid) INTO v_def
  FROM pg_constraint WHERE conname = 'notifications_type_check' AND conrelid = 'public.notifications'::regclass;

  IF v_def IS NULL OR v_def LIKE '%drawer_new_title%' THEN
    RETURN;
  END IF;

  SELECT array_agg(DISTINCT m[1]) INTO v_types FROM regexp_matches(v_def, '''([a-z_]+)''', 'g') AS m;
  v_types := array_append(v_types, 'drawer_new_title');

  ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
  EXECUTE format(
    'ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type = ANY (%L::text[]))',
    v_types
  );
END $$;

CREATE OR REPLACE FUNCTION public.write_event_notification(_recipient uuid, _actor uuid, _type text, _title text, _message text, _content text, _event uuid, _key text, _context jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE enabled boolean;
BEGIN
 IF _recipient IS NULL OR _recipient=_actor THEN RETURN; END IF;
 SELECT CASE _type WHEN 'activity_like' THEN activity_likes WHEN 'activity_comment' THEN activity_comments WHEN 'recommendation' THEN recommendations WHEN 'friend_accepted' THEN friendship_updates WHEN 'drawer_new_title' THEN followed_updates ELSE true END INTO enabled FROM public.notification_preferences WHERE user_id=_recipient;
 IF enabled IS false THEN RETURN; END IF;
 INSERT INTO public.notifications(user_id,related_user_id,type,title,message,related_content_id,event_id,event_key,context) VALUES (_recipient,_actor,_type,_title,_message,_content,_event,_key,coalesce(_context,'{}'::jsonb)) ON CONFLICT (user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
END; $function$;

CREATE OR REPLACE FUNCTION public.notify_collection_followers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_collection public.curated_drawers%ROWTYPE;
  v_follower uuid;
  v_key text := NEW.media_type || '-' || NEW.tmdb_id;
BEGIN
  SELECT * INTO v_collection FROM public.curated_drawers WHERE id = NEW.drawer_id;
  IF NOT FOUND OR NOT v_collection.is_published THEN
    RETURN NEW;
  END IF;

  FOR v_follower IN
    SELECT f.user_id FROM public.curated_drawer_follows f WHERE f.drawer_id = NEW.drawer_id
  LOOP
    IF public.is_premium(v_follower) THEN
      PERFORM public.write_event_notification(
        v_follower, NULL, 'drawer_new_title',
        'Novidade em ' || v_collection.name,
        NEW.title || ' entrou na coleção.',
        v_key, NULL,
        'collection:' || NEW.drawer_id || ':' || v_key,
        jsonb_build_object('kind', 'collection', 'drawer_id', NEW.drawer_id, 'slug', v_collection.slug, 'drawer_name', v_collection.name)
      );
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_collection_followers() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS curated_drawer_items_notify_followers ON public.curated_drawer_items;
CREATE TRIGGER curated_drawer_items_notify_followers
  AFTER INSERT ON public.curated_drawer_items
  FOR EACH ROW EXECUTE FUNCTION public.notify_collection_followers();

CREATE OR REPLACE FUNCTION public.notify_drawer_followers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_drawer public.user_custom_drawers%ROWTYPE;
  v_follower uuid;
  v_actor uuid;
BEGIN
  IF NEW.drawer_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.drawer_follows f WHERE f.drawer_id = NEW.drawer_id::uuid) THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_drawer FROM public.user_custom_drawers WHERE id = NEW.drawer_id::uuid;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  v_actor := coalesce(auth.uid(), v_drawer.user_id);

  FOR v_follower IN
    SELECT f.user_id FROM public.drawer_follows f WHERE f.drawer_id = v_drawer.id
  LOOP
    IF v_follower <> v_actor
       AND public.is_premium(v_follower)
       AND public.can_view_custom_drawer(v_drawer.id, v_follower)
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
         WHERE n.user_id = v_follower
           AND n.type = 'drawer_new_title'
           AND n.context->>'drawer_id' = v_drawer.id::text
           AND n.created_at > now() - interval '6 hours'
       ) THEN
      PERFORM public.write_event_notification(
        v_follower, v_actor, 'drawer_new_title',
        'Novidade em ' || v_drawer.name,
        coalesce(NEW.production_data->>'title', 'Um título') || ' entrou na gavetta.',
        NEW.production_id, NULL,
        'drawer:' || v_drawer.id || ':' || NEW.production_id,
        jsonb_build_object('kind', 'drawer', 'drawer_id', v_drawer.id, 'slug', v_drawer.public_slug, 'drawer_name', v_drawer.name)
      );
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_drawer_followers() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS user_drawer_assignments_notify_followers ON public.user_drawer_assignments;
CREATE TRIGGER user_drawer_assignments_notify_followers
  AFTER INSERT ON public.user_drawer_assignments
  FOR EACH ROW EXECUTE FUNCTION public.notify_drawer_followers();
