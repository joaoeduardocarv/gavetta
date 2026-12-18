-- Auditoria S1/S3: pedidos de amizade e convites de gaveta compartilhada só
-- podem nascer como 'pending'. Antes, o cliente podia inserir status
-- 'accepted' e virar amigo/membro de qualquer pessoa sem consentimento,
-- ganhando acesso a gavetas, notas e perfis privados.
-- Aceitar continua sendo um UPDATE feito apenas pelo destinatário
-- (políticas existentes). Backend (service_role/postgres) não é afetado.
--
-- Idempotente. Reversão (manual):
--   DROP TRIGGER IF EXISTS friendships_insert_pending_only ON public.friendships;
--   DROP TRIGGER IF EXISTS shared_drawer_members_insert_pending_only ON public.shared_drawer_members;
--   DROP FUNCTION IF EXISTS public.enforce_pending_status_on_client_insert();
--   ALTER TABLE public.shared_drawer_members DROP CONSTRAINT IF EXISTS shared_drawer_members_status_check;
--   DROP INDEX IF EXISTS public.friendships_addressee_id_idx;
--   DROP INDEX IF EXISTS public.recommendations_receiver_id_idx;
--   DROP INDEX IF EXISTS public.recommendations_sender_id_idx;
--   DROP INDEX IF EXISTS public.shared_drawer_members_user_id_idx;

CREATE OR REPLACE FUNCTION public.enforce_pending_status_on_client_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- SECURITY INVOKER: current_user é o papel de quem chamou.
  IF current_user IN ('anon', 'authenticated')
     AND NEW.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Convites e pedidos só podem ser criados como pendentes'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_pending_status_on_client_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS friendships_insert_pending_only ON public.friendships;
CREATE TRIGGER friendships_insert_pending_only
  BEFORE INSERT ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pending_status_on_client_insert();

DROP TRIGGER IF EXISTS shared_drawer_members_insert_pending_only ON public.shared_drawer_members;
CREATE TRIGGER shared_drawer_members_insert_pending_only
  BEFORE INSERT ON public.shared_drawer_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_pending_status_on_client_insert();

-- Valores válidos de status (NOT VALID: não falha por linhas antigas,
-- mas vale para tudo que for inserido ou alterado daqui em diante).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'shared_drawer_members_status_check'
      AND conrelid = 'public.shared_drawer_members'::regclass
  ) THEN
    ALTER TABLE public.shared_drawer_members
      ADD CONSTRAINT shared_drawer_members_status_check
      CHECK (status IN ('pending', 'accepted', 'rejected')) NOT VALID;
  END IF;
END $$;

-- Auditoria P1: índices usados pelas políticas RLS sociais.
CREATE INDEX IF NOT EXISTS friendships_addressee_id_idx ON public.friendships (addressee_id);
CREATE INDEX IF NOT EXISTS recommendations_receiver_id_idx ON public.recommendations (receiver_id);
CREATE INDEX IF NOT EXISTS recommendations_sender_id_idx ON public.recommendations (sender_id);
CREATE INDEX IF NOT EXISTS shared_drawer_members_user_id_idx ON public.shared_drawer_members (user_id);
