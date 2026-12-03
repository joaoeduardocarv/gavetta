ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS theme_preference text NOT NULL DEFAULT 'light';

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_theme_preference_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_theme_preference_check
  CHECK (theme_preference IN ('light', 'dark', 'cinema-noir', 'technicolor', 'cine-marrocos'));

CREATE OR REPLACE FUNCTION public.enforce_premium_theme()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.theme_preference IN ('cinema-noir', 'technicolor', 'cine-marrocos')
     AND (TG_OP = 'INSERT' OR NEW.theme_preference IS DISTINCT FROM OLD.theme_preference)
     AND NOT public.is_premium(NEW.id) THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED: Temas extras são exclusivos do Gavetta+'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_premium_theme ON public.profiles;
CREATE TRIGGER trg_enforce_premium_theme
  BEFORE INSERT OR UPDATE OF theme_preference ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_premium_theme();

CREATE OR REPLACE FUNCTION public.get_users_premium_status(_user_ids uuid[])
RETURNS TABLE (user_id uuid, is_premium boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH requested AS (
    SELECT DISTINCT u AS id
    FROM unnest(COALESCE(_user_ids, ARRAY[]::uuid[])) AS u
    WHERE u IS NOT NULL
    LIMIT 100
  )
  SELECT
    p.id AS user_id,
    public.is_premium(p.id) AS is_premium
  FROM requested r
  JOIN public.profiles p ON p.id = r.id
  WHERE CASE
    WHEN auth.uid() IS NULL THEN p.is_public = true
    ELSE (
      p.id = auth.uid()
      OR p.is_public = true
      OR public.is_profile_visible_to_viewer(p.id)
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.get_users_premium_status(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_users_premium_status(uuid[]) TO anon, authenticated, service_role;