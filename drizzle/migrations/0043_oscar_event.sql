-- Gavettas, Fase 3: o Meu Oscar 2027 vira o primeiro "Evento".
--
-- * oscar_editions.status controla quem vê: 'draft' (só admin, como hoje),
--   'open' (todos os usuários montam a cédula), 'locked' (cédulas travadas) e
--   'finished' (resultado publicado). locks_at trava as cédulas sozinho na hora
--   da cerimônia, mesmo com status 'open'.
-- * oscar_editions.mode continua: 'predictions' = Esquenta (palpites livres),
--   'official' = Valendo (só indicados oficiais).
-- * Cada usuário mexe só na própria cédula, e só enquanto o evento está aberto.
-- * oscar_friends_board: bolão automático entre amigos. Antes da trava mostra só
--   quem participa e quantas categorias escolheu; depois revela palpites e pontos.
-- * Pontuação: 1 ponto por categoria certa; desempate pelas categorias principais.
-- * Avisos (tipo 'event_update', preferência event_updates): abertura, indicados
--   oficiais e resultado.
--
-- Idempotente. Para desfazer:
--   DROP TRIGGER IF EXISTS oscar_editions_notify ON public.oscar_editions;
--   DROP FUNCTION IF EXISTS public.notify_oscar_edition_change(), public.oscar_friends_board(uuid),
--     public.oscar_ballot_score(uuid), public.oscar_pick_is_hit(uuid, uuid, jsonb),
--     public.oscar_pick_editable(uuid, uuid), public.oscar_edition_editable(uuid),
--     public.oscar_edition_visible(uuid);
--   recriar as políticas "Admins manage own oscar ballot/picks" da 0011 e
--   write_event_notification como na 0041; remover as colunas status, locks_at
--   e notification_preferences.event_updates.

-- 1. Publicação e trava -------------------------------------------------------
ALTER TABLE public.oscar_editions ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft';
ALTER TABLE public.oscar_editions ADD COLUMN IF NOT EXISTS locks_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'oscar_editions_status_check') THEN
    ALTER TABLE public.oscar_editions
      ADD CONSTRAINT oscar_editions_status_check CHECK (status IN ('draft', 'open', 'locked', 'finished'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'oscar_picks_free_pick_size') THEN
    ALTER TABLE public.oscar_picks
      ADD CONSTRAINT oscar_picks_free_pick_size CHECK (free_pick IS NULL OR pg_column_size(free_pick) <= 4096);
  END IF;
END $$;

-- Cerimônia de 2027: trava às 20h de Brasília (o admin pode ajustar no painel).
UPDATE public.oscar_editions
SET locks_at = (ceremony_date::text || ' 20:00:00-03')::timestamptz
WHERE locks_at IS NULL AND ceremony_date IS NOT NULL;

-- 2. Funções de acesso --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.oscar_edition_visible(_edition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.oscar_editions e
    WHERE e.id = _edition_id
      AND (e.status <> 'draft' OR public.has_role(auth.uid(), 'admin'))
  );
$$;

CREATE OR REPLACE FUNCTION public.oscar_edition_editable(_edition_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.oscar_editions e
    WHERE e.id = _edition_id
      AND (e.status = 'open' OR (e.status = 'draft' AND public.has_role(auth.uid(), 'admin')))
      AND (e.locks_at IS NULL OR now() < e.locks_at)
  );
$$;

-- A cédula é do usuário, o evento está aberto e a categoria é dessa edição.
CREATE OR REPLACE FUNCTION public.oscar_pick_editable(_ballot_id uuid, _category_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.oscar_ballots b
    JOIN public.oscar_categories c ON c.id = _category_id AND c.edition_id = b.edition_id
    WHERE b.id = _ballot_id
      AND b.user_id = auth.uid()
      AND public.oscar_edition_editable(b.edition_id)
  );
$$;

REVOKE ALL ON FUNCTION public.oscar_edition_visible(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.oscar_edition_editable(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.oscar_pick_editable(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.oscar_edition_visible(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.oscar_edition_editable(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.oscar_pick_editable(uuid, uuid) TO authenticated, service_role;

-- 3. Políticas ------------------------------------------------------------------
-- Admin continua gerenciando edição, categorias e indicados (políticas da 0011).
DROP POLICY IF EXISTS "Read open oscar editions" ON public.oscar_editions;
CREATE POLICY "Read open oscar editions" ON public.oscar_editions
  FOR SELECT TO authenticated USING (status <> 'draft');

DROP POLICY IF EXISTS "Read open oscar categories" ON public.oscar_categories;
CREATE POLICY "Read open oscar categories" ON public.oscar_categories
  FOR SELECT TO authenticated USING (public.oscar_edition_visible(edition_id));

DROP POLICY IF EXISTS "Read open oscar nominees" ON public.oscar_nominees;
CREATE POLICY "Read open oscar nominees" ON public.oscar_nominees
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.oscar_categories c WHERE c.id = category_id AND public.oscar_edition_visible(c.edition_id))
  );

DROP POLICY IF EXISTS "Admins manage own oscar ballot" ON public.oscar_ballots;
DROP POLICY IF EXISTS "Users read own oscar ballot" ON public.oscar_ballots;
DROP POLICY IF EXISTS "Users create own oscar ballot" ON public.oscar_ballots;
DROP POLICY IF EXISTS "Users update own oscar ballot" ON public.oscar_ballots;
CREATE POLICY "Users read own oscar ballot" ON public.oscar_ballots
  FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.oscar_edition_visible(edition_id));
CREATE POLICY "Users create own oscar ballot" ON public.oscar_ballots
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.oscar_edition_editable(edition_id));
CREATE POLICY "Users update own oscar ballot" ON public.oscar_ballots
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND public.oscar_edition_editable(edition_id))
  WITH CHECK (user_id = auth.uid() AND public.oscar_edition_editable(edition_id));

DROP POLICY IF EXISTS "Admins manage own oscar picks" ON public.oscar_picks;
DROP POLICY IF EXISTS "Users read own oscar picks" ON public.oscar_picks;
DROP POLICY IF EXISTS "Users write own oscar picks" ON public.oscar_picks;
DROP POLICY IF EXISTS "Users change own oscar picks" ON public.oscar_picks;
DROP POLICY IF EXISTS "Users delete own oscar picks" ON public.oscar_picks;
CREATE POLICY "Users read own oscar picks" ON public.oscar_picks
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.oscar_ballots b WHERE b.id = ballot_id AND b.user_id = auth.uid())
  );
CREATE POLICY "Users write own oscar picks" ON public.oscar_picks
  FOR INSERT TO authenticated WITH CHECK (public.oscar_pick_editable(ballot_id, category_id));
CREATE POLICY "Users change own oscar picks" ON public.oscar_picks
  FOR UPDATE TO authenticated
  USING (public.oscar_pick_editable(ballot_id, category_id))
  WITH CHECK (public.oscar_pick_editable(ballot_id, category_id));
CREATE POLICY "Users delete own oscar picks" ON public.oscar_picks
  FOR DELETE TO authenticated USING (public.oscar_pick_editable(ballot_id, category_id));

-- 4. Pontuação ------------------------------------------------------------------
-- Acerto: o palpite aponta para um vencedor da categoria (pelo indicado escolhido
-- ou pelo mesmo id do TMDB: filme nas categorias de filme, pessoa nas de pessoa).
CREATE OR REPLACE FUNCTION public.oscar_pick_is_hit(_category_id uuid, _nominee_id uuid, _pick jsonb)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(_pick->>'kind', '') <> 'skipped' AND EXISTS (
    SELECT 1 FROM public.oscar_nominees w
    WHERE w.category_id = _category_id
      AND w.is_winner
      AND (
        w.id = _nominee_id
        OR (
          coalesce(w.tmdb_id, 0) > 0
          AND coalesce(_pick->>'tmdb_id', '') ~ '^[0-9]{1,9}$'
          AND (_pick->>'tmdb_id')::integer = w.tmdb_id
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.oscar_ballot_score(_ballot_id uuid)
RETURNS TABLE (points integer, major_points integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    count(*) FILTER (WHERE hit)::integer,
    count(*) FILTER (WHERE hit AND is_major)::integer
  FROM (
    SELECT public.oscar_pick_is_hit(p.category_id, p.will_win_nominee_id, p.free_pick) AS hit, c.is_major
    FROM public.oscar_picks p
    JOIN public.oscar_categories c ON c.id = p.category_id
    WHERE p.ballot_id = _ballot_id
  ) s;
$$;

REVOKE ALL ON FUNCTION public.oscar_pick_is_hit(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.oscar_ballot_score(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.oscar_pick_is_hit(uuid, uuid, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.oscar_ballot_score(uuid) TO service_role;

-- 5. Bolão dos amigos -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.oscar_friends_board(_edition_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_edition public.oscar_editions%ROWTYPE;
  v_revealed boolean;
  v_winners integer;
  v_participants jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_edition FROM public.oscar_editions WHERE id = _edition_id;
  IF NOT FOUND OR (v_edition.status = 'draft' AND NOT public.has_role(v_uid, 'admin')) THEN
    RETURN NULL;
  END IF;

  v_revealed := v_edition.status IN ('locked', 'finished')
    OR (v_edition.locks_at IS NOT NULL AND now() >= v_edition.locks_at);

  SELECT count(*) INTO v_winners
  FROM public.oscar_nominees n
  JOIN public.oscar_categories c ON c.id = n.category_id
  WHERE c.edition_id = _edition_id AND n.is_winner;

  SELECT coalesce(jsonb_agg(row_data ORDER BY points DESC NULLS LAST, major_points DESC NULLS LAST, is_me DESC, lower(username)), '[]'::jsonb)
  INTO v_participants
  FROM (
    SELECT
      p.username,
      b.user_id = v_uid AS is_me,
      CASE WHEN v_revealed THEN s.points END AS points,
      CASE WHEN v_revealed THEN s.major_points END AS major_points,
      jsonb_build_object(
        'username', p.username,
        'avatar_url', p.avatar_url,
        'is_me', b.user_id = v_uid,
        'picks_count', (
          SELECT count(*) FROM public.oscar_picks k
          WHERE k.ballot_id = b.id AND coalesce(k.free_pick->>'kind', '') <> 'skipped'
        ),
        'completed', b.completed_at IS NOT NULL,
        'points', CASE WHEN v_revealed THEN s.points END,
        'major_points', CASE WHEN v_revealed THEN s.major_points END,
        'picks', CASE WHEN v_revealed THEN (
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'category_id', c.id,
            'category', c.name,
            'is_major', c.is_major,
            'title', k.free_pick->>'title',
            'sub', k.free_pick->>'sub',
            'image', k.free_pick->>'image',
            'kind', k.free_pick->>'kind',
            'hit', public.oscar_pick_is_hit(k.category_id, k.will_win_nominee_id, k.free_pick)
          ) ORDER BY c.sort_order), '[]'::jsonb)
          FROM public.oscar_picks k
          JOIN public.oscar_categories c ON c.id = k.category_id
          WHERE k.ballot_id = b.id AND coalesce(k.free_pick->>'kind', '') <> 'skipped'
        ) END
      ) AS row_data
    FROM public.oscar_ballots b
    JOIN public.profiles p ON p.id = b.user_id
    CROSS JOIN LATERAL public.oscar_ballot_score(b.id) s
    WHERE b.edition_id = _edition_id
      AND EXISTS (SELECT 1 FROM public.oscar_picks k WHERE k.ballot_id = b.id)
      AND (
        b.user_id = v_uid
        OR (
          EXISTS (
            SELECT 1 FROM public.friendships f
            WHERE f.status = 'accepted'
              AND ((f.requester_id = v_uid AND f.addressee_id = b.user_id)
                OR (f.addressee_id = v_uid AND f.requester_id = b.user_id))
          )
          AND NOT EXISTS (SELECT 1 FROM public.account_blocks x WHERE x.user_id = b.user_id)
        )
      )
  ) t;

  RETURN jsonb_build_object(
    'status', v_edition.status,
    'mode', v_edition.mode,
    'locks_at', v_edition.locks_at,
    'revealed', v_revealed,
    'winners_marked', v_winners,
    'participants', v_participants
  );
END;
$$;

REVOKE ALL ON FUNCTION public.oscar_friends_board(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.oscar_friends_board(uuid) TO authenticated, service_role;

-- 6. Avisos ----------------------------------------------------------------------
ALTER TABLE public.notification_preferences ADD COLUMN IF NOT EXISTS event_updates boolean NOT NULL DEFAULT true;

DO $$
DECLARE
  v_def text;
  v_types text[];
BEGIN
  SELECT pg_get_constraintdef(oid) INTO v_def
  FROM pg_constraint WHERE conname = 'notifications_type_check' AND conrelid = 'public.notifications'::regclass;

  IF v_def IS NULL OR v_def LIKE '%event_update%' THEN
    RETURN;
  END IF;

  -- A regra pode estar como ARRAY['a'::text, ...] (original) ou '{a,b}'::text[]
  -- (como a 0041 a regravou). Lê os dois formatos.
  IF v_def ~ '\{[^}]*\}' THEN
    SELECT array_agg(DISTINCT btrim(t, ' "')) INTO v_types
    FROM unnest(string_to_array((regexp_match(v_def, '\{([^}]*)\}'))[1], ',')) AS t;
  ELSE
    SELECT array_agg(DISTINCT m[1]) INTO v_types FROM regexp_matches(v_def, '''([a-z_]+)''', 'g') AS m;
  END IF;

  -- Nunca encolher a regra: sem os tipos já existentes, a migration aborta.
  IF v_types IS NULL OR NOT (v_types @> ARRAY['activity', 'friend_request', 'drawer_new_title']) THEN
    RAISE EXCEPTION 'notifications_type_check inesperada: %', v_def;
  END IF;
  v_types := array_append(v_types, 'event_update');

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
 SELECT CASE _type WHEN 'activity_like' THEN activity_likes WHEN 'activity_comment' THEN activity_comments WHEN 'recommendation' THEN recommendations WHEN 'friend_accepted' THEN friendship_updates WHEN 'drawer_new_title' THEN followed_updates WHEN 'event_update' THEN event_updates ELSE true END INTO enabled FROM public.notification_preferences WHERE user_id=_recipient;
 IF enabled IS false THEN RETURN; END IF;
 INSERT INTO public.notifications(user_id,related_user_id,type,title,message,related_content_id,event_id,event_key,context) VALUES (_recipient,_actor,_type,_title,_message,_content,_event,_key,coalesce(_context,'{}'::jsonb)) ON CONFLICT (user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
END; $function$;

CREATE OR REPLACE FUNCTION public.notify_oscar_edition_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text := 'Meu Oscar ' || NEW.year;
  v_context jsonb := jsonb_build_object('kind', 'event', 'path', '/meu-oscar-' || NEW.year, 'edition_id', NEW.id);
  v_key text := 'event:oscar:' || NEW.id || ':';
  v_user uuid;
  v_ballot uuid;
  v_points integer;
BEGIN
  -- Contas bloqueadas não recebem nenhum aviso do evento.
  -- Abertura: todos os usuários.
  IF NEW.status = 'open' AND OLD.status IS DISTINCT FROM 'open' AND OLD.status = 'draft' THEN
    FOR v_user IN
      SELECT p.id FROM public.profiles p
      WHERE NOT EXISTS (SELECT 1 FROM public.account_blocks x WHERE x.user_id = p.id)
    LOOP
      PERFORM public.write_event_notification(
        v_user, NULL, 'event_update',
        v_name || ' está aberto',
        'Monte sua cédula e dispute o bolão com seus amigos.',
        NULL, NULL, v_key || 'open', v_context
      );
    END LOOP;
  END IF;

  -- Indicados oficiais com o evento aberto: quem já tem cédula revisa.
  IF NEW.mode = 'official' AND OLD.mode IS DISTINCT FROM 'official' AND NEW.status = 'open' THEN
    FOR v_user IN
      SELECT b.user_id FROM public.oscar_ballots b
      WHERE b.edition_id = NEW.id
        AND NOT EXISTS (SELECT 1 FROM public.account_blocks x WHERE x.user_id = b.user_id)
    LOOP
      PERFORM public.write_event_notification(
        v_user, NULL, 'event_update',
        'Saíram os indicados oficiais',
        'Revise sua cédula do ' || v_name || ': agora vale ponto.',
        NULL, NULL, v_key || 'official', v_context
      );
    END LOOP;
  END IF;

  -- Resultado: cada participante recebe a própria pontuação.
  IF NEW.status = 'finished' AND OLD.status IS DISTINCT FROM 'finished' THEN
    FOR v_ballot, v_user IN
      SELECT b.id, b.user_id FROM public.oscar_ballots b
      WHERE b.edition_id = NEW.id
        AND EXISTS (SELECT 1 FROM public.oscar_picks k WHERE k.ballot_id = b.id)
        AND NOT EXISTS (SELECT 1 FROM public.account_blocks x WHERE x.user_id = b.user_id)
    LOOP
      SELECT s.points INTO v_points FROM public.oscar_ballot_score(v_ballot) s;
      PERFORM public.write_event_notification(
        v_user, NULL, 'event_update',
        'Resultado do bolão do ' || v_name,
        'Você fez ' || v_points || CASE WHEN v_points = 1 THEN ' ponto' ELSE ' pontos' END || '. Veja o ranking dos seus amigos.',
        NULL, NULL, v_key || 'finished', v_context
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_oscar_edition_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS oscar_editions_notify ON public.oscar_editions;
CREATE TRIGGER oscar_editions_notify
  AFTER UPDATE OF status, mode ON public.oscar_editions
  FOR EACH ROW EXECUTE FUNCTION public.notify_oscar_edition_change();
