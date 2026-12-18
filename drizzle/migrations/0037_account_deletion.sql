-- Auditoria S4 (LGPD art. 18, VI): exclusão de conta pelo próprio usuário.
-- Esta função apaga os dados pessoais guardados em tabelas SEM chave
-- estrangeira para auth.users/profiles. O restante é apagado em cascata
-- quando a edge function `delete-account` remove o usuário do Auth.
-- Só o backend (service_role) pode executá-la.
--
-- billing_events é mantida de propósito: é o registro das operações de
-- pagamento (obrigação legal/fiscal, LGPD art. 16, I) e já guarda apenas
-- campos operacionais (ver _shared/billing/privacy.ts).
--
-- Idempotente. Reversão (manual):
--   DROP FUNCTION IF EXISTS public.delete_user_personal_data(uuid);

CREATE OR REPLACE FUNCTION public.delete_user_personal_data(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'user id required';
  END IF;

  -- Contas usadas para administrar o app ficam referenciadas em registros
  -- de auditoria (cortesias, bloqueios, campanhas); não são excluídas aqui.
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin') THEN
    RAISE EXCEPTION 'ADMIN_ACCOUNT' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.episode_ratings WHERE user_id = _user_id;
  DELETE FROM public.watched_episodes WHERE user_id = _user_id;
  DELETE FROM public.feature_events WHERE user_id = _user_id;
  DELETE FROM public.notification_preferences WHERE user_id = _user_id;
  DELETE FROM public.recommendations WHERE sender_id = _user_id OR receiver_id = _user_id;
  DELETE FROM public.shared_drawer_members WHERE user_id = _user_id OR invited_by = _user_id;
  -- Itens que membros adicionaram nas gavetas personalizadas do usuário
  -- (gravados com user_id do dono) saem pela cascata de user_drawer_assignments.
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_personal_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_personal_data(uuid) TO service_role;
