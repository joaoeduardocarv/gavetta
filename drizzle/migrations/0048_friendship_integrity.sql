-- Dia 4: integridade das amizades e avisos sociais.
-- 1) Ninguém pede amizade a si mesmo e só existe um vínculo por par de pessoas
--    (antes A→B e B→A podiam coexistir e virar amizade em dobro).
-- 2) Pedido para quem já te pediu: aceita o pedido existente em vez de duplicar.
-- 3) Reenviar pedido recusado ou cancelado gera no máximo 1 aviso por dia por par.
-- 4) Pedido cancelado ou recusado apaga o aviso "quer ser seu amigo" ainda não lido.
-- 5) Contas suspensas (account_blocks) não geram nem recebem avisos sociais e não
--    aparecem na busca por @.
-- Produção em 22/12/2026: 0 pares invertidos e 0 pedidos para si mesmo.
-- Reverter: ver o bloco "Reverter" no fim do arquivo.

ALTER TABLE public.friendships DROP CONSTRAINT IF EXISTS friendships_not_self;
ALTER TABLE public.friendships ADD CONSTRAINT friendships_not_self CHECK (requester_id <> addressee_id);

CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair_unique
  ON public.friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

CREATE OR REPLACE FUNCTION public.friendship_accept_reverse_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE reverse_id uuid;
BEGIN
  SELECT id INTO reverse_id FROM public.friendships
   WHERE requester_id = NEW.addressee_id AND addressee_id = NEW.requester_id AND status = 'pending';
  IF reverse_id IS NOT NULL THEN
    -- Quem pede é o destinatário do pedido existente: equivale a aceitar.
    UPDATE public.friendships SET status = 'accepted' WHERE id = reverse_id;
    RETURN NULL; -- não cria a linha nova
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS friendships_accept_reverse ON public.friendships;
CREATE TRIGGER friendships_accept_reverse
  BEFORE INSERT ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.friendship_accept_reverse_request();

CREATE OR REPLACE FUNCTION public.friendship_cleanup_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF OLD.status = 'pending' THEN
    DELETE FROM public.notifications
     WHERE type = 'friend_request' AND event_id = OLD.id AND user_id = OLD.addressee_id AND is_read = false;
  END IF;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS friendships_cleanup_notifications ON public.friendships;
CREATE TRIGGER friendships_cleanup_notifications
  AFTER DELETE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.friendship_cleanup_notifications();

CREATE OR REPLACE FUNCTION public.write_event_notification(_recipient uuid, _actor uuid, _type text, _title text, _message text, _content text, _event uuid, _key text, _context jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE enabled boolean;
BEGIN
 IF _recipient IS NULL OR _recipient=_actor THEN RETURN; END IF;
 -- Contas suspensas não geram nem recebem avisos sociais.
 IF EXISTS (SELECT 1 FROM public.account_blocks b WHERE b.user_id IN (_recipient, _actor)) THEN RETURN; END IF;
 SELECT CASE _type WHEN 'activity_like' THEN activity_likes WHEN 'activity_comment' THEN activity_comments WHEN 'recommendation' THEN recommendations WHEN 'friend_accepted' THEN friendship_updates WHEN 'drawer_new_title' THEN followed_updates WHEN 'event_update' THEN event_updates ELSE true END INTO enabled FROM public.notification_preferences WHERE user_id=_recipient;
 IF enabled IS false THEN RETURN; END IF;
 -- Pedido de amizade reenviado: no máximo 1 aviso por dia (Brasília) por par.
 IF _type = 'friend_request' AND _actor IS NOT NULL THEN
   _key := 'friend_request:' || _actor || ':' || to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');
 END IF;
 INSERT INTO public.notifications(user_id,related_user_id,type,title,message,related_content_id,event_id,event_key,context) VALUES (_recipient,_actor,_type,_title,_message,_content,_event,_key,coalesce(_context,'{}'::jsonb)) ON CONFLICT (user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
END; $function$;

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

  -- Tira o @ e escapa % e _ (no ILIKE, _ é coringa).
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
  ORDER BY (lower(p.handle) = v_clean) DESC, (p.handle ILIKE v_clean || '%') DESC, p.handle
  LIMIT 10;
END;
$function$;

-- Reverter:
-- DROP TRIGGER IF EXISTS friendships_accept_reverse ON public.friendships;
-- DROP FUNCTION IF EXISTS public.friendship_accept_reverse_request();
-- DROP TRIGGER IF EXISTS friendships_cleanup_notifications ON public.friendships;
-- DROP FUNCTION IF EXISTS public.friendship_cleanup_notifications();
-- DROP INDEX IF EXISTS public.friendships_pair_unique;
-- ALTER TABLE public.friendships DROP CONSTRAINT IF EXISTS friendships_not_self;
-- write_event_notification e search_profiles_by_handle: recriar a versão de 0043 e a do banco anterior.
