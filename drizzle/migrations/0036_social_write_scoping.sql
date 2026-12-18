-- Auditoria S9 (parcial), S10 e S11: restringe gravações sociais ao que a
-- interface já faz. Nada muda para quem usa o app normalmente.
--
-- S10: um item próprio só pode apontar para uma gaveta padrão (id textual,
--      ex.: 'watched', 'to-watch') ou para uma gaveta personalizada do próprio
--      usuário. Antes era possível injetar itens numa gaveta compartilhada
--      alheia. Itens adicionados por membros continuam passando pela política
--      "Shared members can add to shared drawers" (user_id = dono da gaveta).
-- S11: recomendações só para amigos aceitos (a interface só lista amigos).
-- S9:  is_activity_participant deixa de ser executável por anon (as políticas
--      que a usam são apenas de usuários autenticados).
--
-- Idempotente. Reversão (manual):
--   ALTER POLICY "Users can create their own assignments" ON public.user_drawer_assignments WITH CHECK (auth.uid() = user_id);
--   ALTER POLICY "Users can update their own assignments" ON public.user_drawer_assignments USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
--   ALTER POLICY "Users can send recommendations" ON public.recommendations WITH CHECK (auth.uid() = sender_id);
--   GRANT EXECUTE ON FUNCTION public.is_activity_participant(uuid, uuid) TO anon;
--   DROP FUNCTION IF EXISTS public.can_use_drawer_id(text);

CREATE OR REPLACE FUNCTION public.can_use_drawer_id(_drawer_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _drawer_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      EXISTS (
        SELECT 1 FROM public.user_custom_drawers d
        WHERE d.id = _drawer_id::uuid AND d.user_id = auth.uid()
      )
    ELSE true
  END;
$$;

REVOKE ALL ON FUNCTION public.can_use_drawer_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_drawer_id(text) TO authenticated, service_role;

ALTER POLICY "Users can create their own assignments"
  ON public.user_drawer_assignments
  WITH CHECK (auth.uid() = user_id AND public.can_use_drawer_id(drawer_id));

ALTER POLICY "Users can update their own assignments"
  ON public.user_drawer_assignments
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id AND public.can_use_drawer_id(drawer_id));

ALTER POLICY "Users can send recommendations"
  ON public.recommendations
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND ((f.requester_id = auth.uid() AND f.addressee_id = recommendations.receiver_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = recommendations.receiver_id))
    )
  );

REVOKE EXECUTE ON FUNCTION public.is_activity_participant(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_activity_participant(uuid, uuid) TO authenticated, service_role;
