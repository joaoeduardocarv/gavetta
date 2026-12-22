-- Dia 4: bloqueio entre usuários (aprovado pelo dono do produto em 22/12/2026).
-- Ao bloquear: desfaz amizade e pedidos, tira dos convites/participações em
-- gavettas compartilhadas um do outro, deixa de seguir as gavettas um do outro e
-- apaga avisos não lidos entre os dois. Enquanto durar: nenhum pede amizade nem
-- convida o outro, um não aparece na busca do outro e não há avisos entre eles.
-- Quem foi bloqueado não é avisado. Perfis marcados como públicos continuam
-- públicos para qualquer pessoa (como na web aberta).
-- Reverter: DROP das funções e gatilhos deste arquivo e DROP TABLE public.user_blocks.

CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON public.user_blocks (blocked_id);

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see who they blocked" ON public.user_blocks;
CREATE POLICY "Users see who they blocked" ON public.user_blocks
  FOR SELECT TO authenticated USING (blocker_id = auth.uid());
-- Escrita só pelas funções abaixo.
REVOKE INSERT, UPDATE, DELETE ON public.user_blocks FROM anon, authenticated;
GRANT SELECT ON public.user_blocks TO authenticated;

CREATE OR REPLACE FUNCTION public.is_blocked_between(_a uuid, _b uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = _a AND blocked_id = _b) OR (blocker_id = _b AND blocked_id = _a)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_blocked_between(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.block_user(_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  IF _user IS NULL OR _user = me THEN RAISE EXCEPTION 'Invalid user' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user) THEN RAISE EXCEPTION 'Invalid user' USING ERRCODE = '22023'; END IF;

  INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (me, _user) ON CONFLICT DO NOTHING;

  DELETE FROM public.friendships
   WHERE (requester_id = me AND addressee_id = _user) OR (requester_id = _user AND addressee_id = me);

  DELETE FROM public.shared_drawer_members m
   USING public.user_custom_drawers d
   WHERE d.id = m.drawer_id
     AND ((d.user_id = me AND m.user_id = _user) OR (d.user_id = _user AND m.user_id = me));

  DELETE FROM public.drawer_follows f
   USING public.user_custom_drawers d
   WHERE d.id = f.drawer_id
     AND ((d.user_id = me AND f.user_id = _user) OR (d.user_id = _user AND f.user_id = me));

  DELETE FROM public.notifications
   WHERE is_read = false
     AND ((user_id = me AND related_user_id = _user) OR (user_id = _user AND related_user_id = me));
END $$;
REVOKE EXECUTE ON FUNCTION public.block_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.block_user(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.unblock_user(_user uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.user_blocks WHERE blocker_id = auth.uid() AND blocked_id = _user;
END $$;
REVOKE EXECUTE ON FUNCTION public.unblock_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unblock_user(uuid) TO authenticated;

-- Lista de quem eu bloqueei (o perfil pode não estar mais visível para mim).
CREATE OR REPLACE FUNCTION public.my_blocked_users()
RETURNS TABLE(id uuid, username text, handle text, avatar_url text, blocked_at timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT p.id, p.username, p.handle, p.avatar_url, b.created_at
  FROM public.user_blocks b JOIN public.profiles p ON p.id = b.blocked_id
  WHERE b.blocker_id = auth.uid()
  ORDER BY b.created_at DESC;
$$;
REVOKE EXECUTE ON FUNCTION public.my_blocked_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_blocked_users() TO authenticated;

-- Pedidos de amizade e convites de gavetta entre pessoas bloqueadas.
-- A mensagem é genérica para não revelar quem bloqueou quem.
CREATE OR REPLACE FUNCTION public.reject_blocked_friendship()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF public.is_blocked_between(NEW.requester_id, NEW.addressee_id) THEN
    RAISE EXCEPTION 'Request not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
-- "friendships_0_block" roda antes de "friendships_accept_reverse" (ordem alfabética).
DROP TRIGGER IF EXISTS friendships_0_block ON public.friendships;
CREATE TRIGGER friendships_0_block
  BEFORE INSERT ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.reject_blocked_friendship();

CREATE OR REPLACE FUNCTION public.reject_blocked_drawer_invite()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE owner uuid;
BEGIN
  SELECT user_id INTO owner FROM public.user_custom_drawers WHERE id = NEW.drawer_id;
  IF public.is_blocked_between(NEW.user_id, coalesce(NEW.invited_by, owner))
     OR public.is_blocked_between(NEW.user_id, owner) THEN
    RAISE EXCEPTION 'Invite not allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shared_drawer_members_0_block ON public.shared_drawer_members;
CREATE TRIGGER shared_drawer_members_0_block
  BEFORE INSERT ON public.shared_drawer_members
  FOR EACH ROW EXECUTE FUNCTION public.reject_blocked_drawer_invite();

-- Avisos: nada entre pessoas bloqueadas (além das regras da 0048).
CREATE OR REPLACE FUNCTION public.write_event_notification(_recipient uuid, _actor uuid, _type text, _title text, _message text, _content text, _event uuid, _key text, _context jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE enabled boolean;
BEGIN
 IF _recipient IS NULL OR _recipient=_actor THEN RETURN; END IF;
 IF EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.user_id IN (_recipient, _actor)) THEN RETURN; END IF;
 IF _actor IS NOT NULL AND public.is_blocked_between(_recipient, _actor) THEN RETURN; END IF;
 SELECT CASE _type WHEN 'activity_like' THEN activity_likes WHEN 'activity_comment' THEN activity_comments WHEN 'recommendation' THEN recommendations WHEN 'friend_accepted' THEN friendship_updates WHEN 'drawer_new_title' THEN followed_updates WHEN 'event_update' THEN event_updates ELSE true END INTO enabled FROM public.notification_preferences WHERE user_id=_recipient;
 IF enabled IS false THEN RETURN; END IF;
 IF _type = 'friend_request' AND _actor IS NOT NULL THEN
   _key := 'friend_request:' || _actor || ':' || to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');
 END IF;
 INSERT INTO public.notifications(user_id,related_user_id,type,title,message,related_content_id,event_id,event_key,context) VALUES (_recipient,_actor,_type,_title,_message,_content,_event,_key,coalesce(_context,'{}'::jsonb)) ON CONFLICT (user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
END; $function$;

-- Busca por @: some quem eu bloqueei e quem me bloqueou.
CREATE OR REPLACE FUNCTION public.search_profiles_by_handle(_query text)
RETURNS TABLE(id uuid, username text, avatar_url text, handle text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_clean text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  v_clean := lower(trim(both from regexp_replace(coalesce(_query, ''), '^\s*@+', '')));
  IF length(v_clean) < 2 THEN
    RETURN;
  END IF;
  v_clean := replace(replace(replace(v_clean, '\', '\\'), '%', '\%'), '_', '\_');

  RETURN QUERY
  SELECT p.id, p.username, p.avatar_url, p.handle
  FROM public.profiles p
  WHERE p.handle IS NOT NULL
    AND p.handle ILIKE '%' || v_clean || '%'
    AND p.id <> auth.uid()
    AND NOT EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.user_id = p.id)
    AND NOT public.is_blocked_between(auth.uid(), p.id)
  ORDER BY (lower(p.handle) = v_clean) DESC, (p.handle ILIKE v_clean || '%') DESC, p.handle
  LIMIT 10;
END;
$function$;
