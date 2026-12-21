-- Gavettas, Fase 1: quem vê cada gaveta, página por link, convites ligados ao
-- Gavetta+, Coleções Gavetta abertas a todos e "seguir" coleções.
--
-- Regras de negócio (aprovadas):
--   * Criar gavetas continua sendo Gavetta+ (política existente).
--   * Quem vê: 'private' (só dono e convidados), 'friends' (amigos aceitos,
--     comportamento atual) ou 'public' (qualquer pessoa com o link).
--     Tornar pública exige Gavetta+; deixar privada ou para amigos, não.
--   * Convidar editores exige Gavetta+ (convites já feitos continuam valendo)
--     e cada gaveta aceita no máximo 10 convidados pendentes ou aceitos.
--     Convidados podem ser usuários grátis.
--   * Coleções Gavetta publicadas: qualquer usuário logado vê e segue.
--     Copiar a coleção (copy_curated_drawer) continua Gavetta+.
--
-- Idempotente. Reversão (manual), na ordem:
--   DROP TABLE IF EXISTS public.curated_drawer_follows;
--   DROP POLICY IF EXISTS "Read published curated drawers" ON public.curated_drawers;
--   DROP POLICY IF EXISTS "Admins read all curated drawers" ON public.curated_drawers;
--   CREATE POLICY "Read curated drawers" ON public.curated_drawers FOR SELECT TO authenticated
--     USING ((is_published AND (SELECT public.is_premium((SELECT auth.uid())))) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
--   DROP TRIGGER IF EXISTS shared_drawer_members_invite_rules ON public.shared_drawer_members;
--   DROP FUNCTION IF EXISTS public.enforce_drawer_invite_rules();
--   DROP FUNCTION IF EXISTS public.get_drawer_page(text);
--   ALTER POLICY "Friends can view all drawer assignments" ON public.user_drawer_assignments USING (<expressão anterior, sem custom_drawer_visibility>);
--   ALTER POLICY "Public profile drawer assignments are viewable" ON public.user_drawer_assignments USING (<expressão anterior>);
--   DROP FUNCTION IF EXISTS public.custom_drawer_visibility(text);
--   DROP TRIGGER IF EXISTS user_custom_drawers_visibility_rules ON public.user_custom_drawers;
--   DROP FUNCTION IF EXISTS public.enforce_drawer_visibility_rules();
--   ALTER TABLE public.user_custom_drawers DROP COLUMN IF EXISTS public_slug, DROP COLUMN IF EXISTS visibility;
--   DELETE FROM public.curated_drawers WHERE slug = 'mcu';

-- 1. Quem vê cada gaveta personalizada --------------------------------------

ALTER TABLE public.user_custom_drawers
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'friends';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_custom_drawers_visibility_check') THEN
    ALTER TABLE public.user_custom_drawers
      ADD CONSTRAINT user_custom_drawers_visibility_check
      CHECK (visibility IN ('private', 'friends', 'public'));
  END IF;
END $$;

-- Identificador do link (/g/<slug>): aleatório, não adivinhável, um por gaveta.
ALTER TABLE public.user_custom_drawers
  ADD COLUMN IF NOT EXISTS public_slug text NOT NULL
  DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

CREATE UNIQUE INDEX IF NOT EXISTS user_custom_drawers_public_slug_key
  ON public.user_custom_drawers (public_slug);

CREATE OR REPLACE FUNCTION public.enforce_drawer_visibility_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  -- SECURITY INVOKER: current_user é o papel de quem escreve. Só vale para
  -- escritas vindas do app; o backend (service role) fica livre.
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.public_slug IS DISTINCT FROM OLD.public_slug THEN
    RAISE EXCEPTION 'O link da gaveta não pode ser alterado' USING ERRCODE = '42501';
  END IF;

  IF NEW.visibility = 'public'
     AND (TG_OP = 'INSERT' OR OLD.visibility IS DISTINCT FROM 'public')
     AND NOT public.is_premium(NEW.user_id)
     AND NOT public.has_role(NEW.user_id, 'admin') THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED: Gavettas públicas são exclusivas do Gavetta+'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_drawer_visibility_rules() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS user_custom_drawers_visibility_rules ON public.user_custom_drawers;
CREATE TRIGGER user_custom_drawers_visibility_rules
  BEFORE INSERT OR UPDATE ON public.user_custom_drawers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_drawer_visibility_rules();

-- Visibilidade da gaveta de um item (NULL = gaveta padrão, sempre segue o perfil).
CREATE OR REPLACE FUNCTION public.custom_drawer_visibility(_drawer_id text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _drawer_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      (SELECT d.visibility FROM public.user_custom_drawers d WHERE d.id = _drawer_id::uuid)
    ELSE NULL
  END;
$$;

REVOKE ALL ON FUNCTION public.custom_drawer_visibility(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.custom_drawer_visibility(text) TO authenticated, service_role;

-- Amigos deixam de ver itens de gavetas "Só eu". Visitantes de perfil público
-- (que não são amigos) só veem itens de gavetas padrão ou públicas.
ALTER POLICY "Friends can view all drawer assignments"
  ON public.user_drawer_assignments
  USING (
    EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND ((f.requester_id = auth.uid() AND f.addressee_id = user_drawer_assignments.user_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = user_drawer_assignments.user_id))
    )
    AND coalesce(public.custom_drawer_visibility(drawer_id), 'friends') <> 'private'
  );

ALTER POLICY "Public profile drawer assignments are viewable"
  ON public.user_drawer_assignments
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = user_drawer_assignments.user_id AND profiles.is_public = true
    )
    AND coalesce(public.custom_drawer_visibility(drawer_id), 'public') = 'public'
  );

-- 2. Página da gaveta por link ----------------------------------------------
-- Devolve só dados de catálogo (título, pôster, tipo, data, gêneros); nunca
-- notas, comentários ou dados pessoais do dono além de nome e avatar.

CREATE OR REPLACE FUNCTION public.get_drawer_page(_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_drawer public.user_custom_drawers%ROWTYPE;
  v_is_owner boolean;
  v_is_member boolean := false;
  v_is_friend boolean := false;
  v_items jsonb;
  v_owner jsonb;
BEGIN
  IF _slug IS NULL OR _slug !~ '^[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_drawer FROM public.user_custom_drawers WHERE public_slug = _slug;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_is_owner := v_viewer IS NOT NULL AND v_viewer = v_drawer.user_id;

  IF v_viewer IS NOT NULL AND NOT v_is_owner THEN
    v_is_member := EXISTS (
      SELECT 1 FROM public.shared_drawer_members m
      WHERE m.drawer_id = v_drawer.id AND m.user_id = v_viewer AND m.status = 'accepted'
    );
    v_is_friend := EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND ((f.requester_id = v_viewer AND f.addressee_id = v_drawer.user_id)
          OR (f.addressee_id = v_viewer AND f.requester_id = v_drawer.user_id))
    );
  END IF;

  IF NOT (
    v_drawer.visibility = 'public'
    OR v_is_owner
    OR v_is_member
    OR (v_drawer.visibility = 'friends' AND v_is_friend)
  ) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object('username', p.username, 'handle', p.handle, 'avatar_url', p.avatar_url)
    INTO v_owner
  FROM public.profiles p WHERE p.id = v_drawer.user_id;

  SELECT coalesce(jsonb_agg(item ORDER BY pos, created_at DESC), '[]'::jsonb) INTO v_items
  FROM (
    SELECT
      a.position AS pos,
      a.created_at,
      jsonb_build_object(
        'production_id', a.production_id,
        'production_type', a.production_type,
        'title', a.production_data->>'title',
        'poster_url', a.production_data->>'posterUrl',
        'release_date', a.production_data->>'releaseDate',
        'type', a.production_data->>'type',
        'genres', CASE WHEN jsonb_typeof(a.production_data->'genres') = 'array'
                       THEN a.production_data->'genres' ELSE '[]'::jsonb END
      ) AS item
    FROM public.user_drawer_assignments a
    WHERE a.user_id = v_drawer.user_id AND a.drawer_id = v_drawer.id::text
    ORDER BY a.position, a.created_at DESC
    LIMIT 500
  ) s;

  RETURN jsonb_build_object(
    'id', v_drawer.id,
    'slug', v_drawer.public_slug,
    'name', v_drawer.name,
    'icon', v_drawer.icon,
    'visibility', v_drawer.visibility,
    'owner', v_owner,
    'is_owner', v_is_owner,
    'is_member', v_is_member,
    'can_edit', v_is_owner OR (v_is_member AND v_drawer.shared_permission = 'open'),
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_drawer_page(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_drawer_page(text) TO anon, authenticated, service_role;

-- 3. Convites para editar: Gavetta+ convida, qualquer um aceita, até 10 -----

CREATE OR REPLACE FUNCTION public.enforce_drawer_invite_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_premium(NEW.invited_by) AND NOT public.has_role(NEW.invited_by, 'admin') THEN
    RAISE EXCEPTION 'PREMIUM_REQUIRED: Convidar amigos para uma gavetta é exclusivo do Gavetta+'
      USING ERRCODE = '42501';
  END IF;

  -- Serializa convites da mesma gaveta para o limite valer sob concorrência.
  -- A contagem roda como quem convida: só o dono convida, e ele enxerga todos
  -- os convites que fez (política "Users can view their shared drawer memberships").
  PERFORM pg_advisory_xact_lock(hashtextextended('drawer-invites:' || NEW.drawer_id::text, 0));

  IF (SELECT count(*) FROM public.shared_drawer_members m
      WHERE m.drawer_id = NEW.drawer_id AND m.status IN ('pending', 'accepted')) >= 10 THEN
    RAISE EXCEPTION 'DRAWER_MEMBER_LIMIT: Esta gavetta já tem 10 convidados'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_drawer_invite_rules() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS shared_drawer_members_invite_rules ON public.shared_drawer_members;
CREATE TRIGGER shared_drawer_members_invite_rules
  BEFORE INSERT ON public.shared_drawer_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_drawer_invite_rules();

-- 4. Coleções Gavetta abertas para leitura ----------------------------------

DROP POLICY IF EXISTS "Read curated drawers" ON public.curated_drawers;
DROP POLICY IF EXISTS "Read published curated drawers" ON public.curated_drawers;
DROP POLICY IF EXISTS "Admins read all curated drawers" ON public.curated_drawers;

CREATE POLICY "Read published curated drawers"
  ON public.curated_drawers FOR SELECT TO authenticated
  USING (is_published);

CREATE POLICY "Admins read all curated drawers"
  ON public.curated_drawers FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- 5. Seguir coleções ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.curated_drawer_follows (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  drawer_id uuid NOT NULL REFERENCES public.curated_drawers(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, drawer_id)
);

CREATE INDEX IF NOT EXISTS curated_drawer_follows_drawer_id_idx
  ON public.curated_drawer_follows (drawer_id);

ALTER TABLE public.curated_drawer_follows ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.curated_drawer_follows FROM anon;
GRANT SELECT, INSERT, DELETE ON public.curated_drawer_follows TO authenticated;
GRANT ALL ON public.curated_drawer_follows TO service_role;

DROP POLICY IF EXISTS "Users read own follows" ON public.curated_drawer_follows;
CREATE POLICY "Users read own follows"
  ON public.curated_drawer_follows FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users follow published collections" ON public.curated_drawer_follows;
CREATE POLICY "Users follow published collections"
  ON public.curated_drawer_follows FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.curated_drawers d WHERE d.id = curated_drawer_follows.drawer_id AND d.is_published)
  );

DROP POLICY IF EXISTS "Users unfollow own follows" ON public.curated_drawer_follows;
CREATE POLICY "Users unfollow own follows"
  ON public.curated_drawer_follows FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 6. Coleção do MCU (filmes, em ordem de lançamento) ------------------------

INSERT INTO public.curated_drawers (slug, name, description, sort_order, is_published)
VALUES (
  'mcu',
  'Universo Cinematográfico Marvel',
  'Todos os filmes do MCU, de Homem de Ferro a Quarteto Fantástico, na ordem de lançamento.',
  1,
  true
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.curated_drawer_items (drawer_id, media_type, tmdb_id, title, poster_url, position)
SELECT d.id, 'movie', v.tmdb_id, v.title, v.poster_url, v.position
FROM public.curated_drawers d
CROSS JOIN (VALUES
  (1,  1726,   'Homem de Ferro', NULL),
  (2,  1724,   'O Incrível Hulk', NULL),
  (3,  10138,  'Homem de Ferro 2', NULL),
  (4,  10195,  'Thor', NULL),
  (5,  1771,   'Capitão América: O Primeiro Vingador', NULL),
  (6,  24428,  'Os Vingadores: The Avengers', 'https://image.tmdb.org/t/p/w300/PtSapjHdDjlVcsqdEo0u7rDE6i.jpg'),
  (7,  68721,  'Homem de Ferro 3', NULL),
  (8,  76338,  'Thor: O Mundo Sombrio', NULL),
  (9,  100402, 'Capitão América 2: O Soldado Invernal', NULL),
  (10, 118340, 'Guardiões da Galáxia', NULL),
  (11, 99861,  'Vingadores: Era de Ultron', 'https://image.tmdb.org/t/p/w300/uvzqTsRmUzk9mJVzX8cMSWMyM5l.jpg'),
  (12, 102899, 'Homem-Formiga', NULL),
  (13, 271110, 'Capitão América: Guerra Civil', NULL),
  (14, 284052, 'Doutor Estranho', NULL),
  (15, 283995, 'Guardiões da Galáxia Vol. 2', NULL),
  (16, 315635, 'Homem-Aranha: De Volta ao Lar', 'https://image.tmdb.org/t/p/w300/1nkwRL17cAGO8A1yu3miRBdvOsl.jpg'),
  (17, 284053, 'Thor: Ragnarok', NULL),
  (18, 284054, 'Pantera Negra', NULL),
  (19, 299536, 'Vingadores: Guerra Infinita', 'https://image.tmdb.org/t/p/w300/A4kvp7vY1BDLrrQIagRCffLKj1t.jpg'),
  (20, 363088, 'Homem-Formiga e a Vespa', NULL),
  (21, 299537, 'Capitã Marvel', NULL),
  (22, 299534, 'Vingadores: Ultimato', 'https://image.tmdb.org/t/p/w300/q6725aR8Zs4IwGMXzZT8aC8lh41.jpg'),
  (23, 429617, 'Homem-Aranha: Longe de Casa', NULL),
  (24, 497698, 'Viúva Negra', 'https://image.tmdb.org/t/p/w300/lrJ9QI2HMbO8N2S2r2v7fjtou5c.jpg'),
  (25, 566525, 'Shang-Chi e a Lenda dos Dez Anéis', 'https://image.tmdb.org/t/p/w300/d3wNegI8XJF8Kto6KhlqPicBRAp.jpg'),
  (26, 524434, 'Eternos', 'https://image.tmdb.org/t/p/w300/2IgZIYa8iTQuLNIcVERwXmh8pUj.jpg'),
  (27, 634649, 'Homem-Aranha: Sem Volta Para Casa', 'https://image.tmdb.org/t/p/w300/xaKydnMw6wR1MBAjS5seGPVusbs.jpg'),
  (28, 453395, 'Doutor Estranho no Multiverso da Loucura', 'https://image.tmdb.org/t/p/w300/7pLIVfovuIf2KQOOvMsKx3Lanrg.jpg'),
  (29, 616037, 'Thor: Amor e Trovão', NULL),
  (30, 505642, 'Pantera Negra: Wakanda para Sempre', 'https://image.tmdb.org/t/p/w300/cryEN3sWlgB2wTzcUNVtDGI8bkM.jpg'),
  (31, 640146, 'Homem-Formiga e a Vespa: Quantumania', NULL),
  (32, 447365, 'Guardiões da Galáxia: Vol. 3', NULL),
  (33, 609681, 'As Marvels', 'https://image.tmdb.org/t/p/w300/wpp5KIwjtrKoWj5H0TSsJdqsDx7.jpg'),
  (34, 533535, 'Deadpool & Wolverine', 'https://image.tmdb.org/t/p/w300/cJFqqiDYprqExaXatu4AaoMzDG2.jpg'),
  (35, 822119, 'Capitão América: Admirável Mundo Novo', 'https://image.tmdb.org/t/p/w300/5nbSgP8f5LMCI0PwVRRaHJaUmR3.jpg'),
  (36, 986056, 'Thunderbolts*', 'https://image.tmdb.org/t/p/w300/3cME244QKWg5mAvcsmthmtx7VR1.jpg'),
  (37, 617126, 'Quarteto Fantástico: Primeiros Passos', 'https://image.tmdb.org/t/p/w300/8F2vIxWycANHW763lnx2hJVtjDC.jpg')
) AS v(position, tmdb_id, title, poster_url)
WHERE d.slug = 'mcu'
ON CONFLICT (drawer_id, media_type, tmdb_id) DO NOTHING;
