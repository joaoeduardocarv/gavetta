-- Auditoria S6: limite de tentativas no login por @handle.
-- Todas as tentativas saem do IP da edge function, o que anula o limite por
-- IP do Supabase Auth. Guardamos apenas hashes SHA-256 (sem @handle ou IP em
-- texto) e só o backend (service_role) acessa.
--
-- Idempotente. Reversão (manual):
--   DROP FUNCTION IF EXISTS public.consume_login_attempt(text, integer, integer);
--   DROP FUNCTION IF EXISTS public.reset_login_attempts(text);
--   DROP TABLE IF EXISTS public.login_attempts;

CREATE TABLE IF NOT EXISTS public.login_attempts (
  id bigserial PRIMARY KEY,
  key_hash text NOT NULL CHECK (key_hash ~ '^[a-z]+:[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS login_attempts_key_created_idx
  ON public.login_attempts (key_hash, created_at DESC);

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_attempts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.login_attempts_id_seq FROM PUBLIC, anon, authenticated;

-- Registra uma tentativa e diz se ela ainda cabe no limite da janela.
CREATE OR REPLACE FUNCTION public.consume_login_attempt(
  _key_hash text,
  _max integer,
  _window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  IF _key_hash IS NULL OR _max IS NULL OR _max < 1
     OR _window_seconds IS NULL OR _window_seconds < 1 THEN
    RAISE EXCEPTION 'invalid rate limit arguments';
  END IF;

  -- Serializa por chave para que requisições simultâneas não furem o limite.
  PERFORM pg_advisory_xact_lock(hashtextextended(_key_hash, 0));

  SELECT count(*) INTO v_count
  FROM public.login_attempts
  WHERE key_hash = _key_hash
    AND created_at > now() - make_interval(secs => _window_seconds);

  IF v_count >= _max THEN
    RETURN false;
  END IF;

  INSERT INTO public.login_attempts (key_hash) VALUES (_key_hash);

  -- Limpeza oportunista de registros antigos (1 dia).
  DELETE FROM public.login_attempts
  WHERE key_hash = _key_hash AND created_at < now() - interval '1 day';

  RETURN true;
END;
$$;

-- Após um login bem-sucedido, zera o contador da conta.
CREATE OR REPLACE FUNCTION public.reset_login_attempts(_key_hash text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.login_attempts WHERE key_hash = _key_hash;
$$;

REVOKE ALL ON FUNCTION public.consume_login_attempt(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_login_attempts(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_login_attempt(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.reset_login_attempts(text) TO service_role;
