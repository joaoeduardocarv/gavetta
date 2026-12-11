CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND NOT EXISTS (SELECT 1 FROM public.account_blocks WHERE user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.prevent_friendship_party_change()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id OR NEW.addressee_id IS DISTINCT FROM OLD.addressee_id THEN
    RAISE EXCEPTION 'Friendship participants cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS friendships_lock_parties ON public.friendships;
CREATE TRIGGER friendships_lock_parties BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.prevent_friendship_party_change();

CREATE OR REPLACE FUNCTION public.prevent_shared_member_identity_change()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.drawer_id IS DISTINCT FROM OLD.drawer_id OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.invited_by IS DISTINCT FROM OLD.invited_by THEN
    RAISE EXCEPTION 'Membership drawer and participants cannot be changed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS shared_drawer_members_lock_identity ON public.shared_drawer_members;
CREATE TRIGGER shared_drawer_members_lock_identity BEFORE UPDATE ON public.shared_drawer_members
  FOR EACH ROW EXECUTE FUNCTION public.prevent_shared_member_identity_change();

DROP POLICY IF EXISTS "Users can update their own membership" ON public.shared_drawer_members;
CREATE POLICY "Users can update their own membership" ON public.shared_drawer_members
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.admin_grant_premium(_user_id uuid, _reason text, _duration text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_reason text := btrim(coalesce(_reason, ''));
  v_expires_at timestamptz;
  v_duration_label text;
  v_grant_id uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'Não é possível conceder cortesia a si mesmo' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;
  IF length(v_reason) = 0 OR length(v_reason) > 300 THEN
    RAISE EXCEPTION 'Informe um motivo válido (até 300 caracteres)';
  END IF;
  CASE _duration
    WHEN '30d' THEN v_expires_at := now() + interval '30 days'; v_duration_label := '30 dias';
    WHEN '90d' THEN v_expires_at := now() + interval '90 days'; v_duration_label := '90 dias';
    WHEN '1y' THEN v_expires_at := now() + interval '1 year'; v_duration_label := '1 ano';
    WHEN 'forever' THEN v_expires_at := NULL; v_duration_label := 'Sem fim';
    ELSE RAISE EXCEPTION 'Validade inválida';
  END CASE;
  INSERT INTO public.premium_grants (user_id, granted_by, reason, expires_at)
  VALUES (_user_id, auth.uid(), v_reason, v_expires_at) RETURNING id INTO v_grant_id;
  INSERT INTO public.feature_events (user_id, feature, metadata)
  VALUES (_user_id, 'premium_grant_granted', jsonb_build_object('label', v_reason, 'detail', v_duration_label,
    'admin_id', auth.uid(), 'grant_id', v_grant_id, 'expires_at', v_expires_at));
  RETURN v_grant_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_email_by_handle(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_email_by_handle(text) TO service_role;

DROP POLICY IF EXISTS "Users can create their own import jobs" ON public.import_jobs;
DROP POLICY IF EXISTS "Users can update their own import jobs" ON public.import_jobs;
REVOKE INSERT, UPDATE ON public.import_jobs FROM anon, authenticated;