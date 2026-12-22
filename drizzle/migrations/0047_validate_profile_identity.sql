-- Dia 3: valida nome e @ quando o próprio usuário altera o perfil.
-- Antes, qualquer valor passava pela API (a tela só permitia trocar o nome).
-- Vale só para UPDATE: o cadastro já normaliza em handle_new_user, e os @s
-- existentes não são tocados. Reverter: DROP TRIGGER profiles_validate_identity
-- ON public.profiles; DROP FUNCTION public.validate_profile_identity();
CREATE OR REPLACE FUNCTION public.validate_profile_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.handle IS DISTINCT FROM OLD.handle THEN
    IF NEW.handle IS NULL THEN
      RAISE EXCEPTION 'Invalid handle' USING ERRCODE = '22023';
    END IF;
    NEW.handle := lower(btrim(NEW.handle));
    IF NEW.handle !~ '^[a-z0-9_]{3,30}$' THEN
      RAISE EXCEPTION 'Invalid handle' USING ERRCODE = '22023';
    END IF;
    IF NEW.handle IN ('admin','administrador','administracao','gavetta','gavettaplus','gavetta_plus',
                      'suporte','ajuda','oficial','moderador','moderacao','sistema','equipe','contato')
       AND NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Reserved handle' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF NEW.username IS DISTINCT FROM OLD.username THEN
    NEW.username := btrim(NEW.username);
    IF NEW.username IS NULL OR length(NEW.username) < 2 OR length(NEW.username) > 50
       OR NEW.username !~ '^[[:alpha:][:digit:]_\-. '']+$' THEN
      RAISE EXCEPTION 'Invalid username' USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS profiles_validate_identity ON public.profiles;
CREATE TRIGGER profiles_validate_identity
  BEFORE UPDATE OF handle, username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.validate_profile_identity();
