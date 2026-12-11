CREATE TABLE public.curated_drawers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.curated_drawer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  drawer_id uuid NOT NULL REFERENCES public.curated_drawers(id) ON DELETE CASCADE,
  media_type text NOT NULL CHECK (media_type IN ('movie','tv')),
  tmdb_id integer NOT NULL,
  title text NOT NULL,
  poster_url text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (drawer_id, media_type, tmdb_id)
);
CREATE INDEX curated_drawer_items_drawer_idx ON public.curated_drawer_items(drawer_id, position);
ALTER TABLE public.curated_drawers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curated_drawer_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.curated_drawers, public.curated_drawer_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.curated_drawers, public.curated_drawer_items TO authenticated;
GRANT ALL ON public.curated_drawers, public.curated_drawer_items TO service_role;

CREATE POLICY "Premium members read published curated drawers" ON public.curated_drawers
  FOR SELECT TO authenticated
  USING ((is_published AND public.is_premium(auth.uid())) OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins manage curated drawers" ON public.curated_drawers
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Premium members read curated items" ON public.curated_drawer_items
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.curated_drawers d WHERE d.id = drawer_id
    AND ((d.is_published AND public.is_premium(auth.uid())) OR public.has_role(auth.uid(), 'admin'))));
CREATE POLICY "Admins manage curated items" ON public.curated_drawer_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.curated_drawers (slug, name, description, sort_order)
VALUES ('oscar-2027', 'Cotados ao Oscar 2027', 'Os filmes mais comentados da próxima temporada de premiações.', 0);

INSERT INTO public.curated_drawer_items (drawer_id, media_type, tmdb_id, title, poster_url, position)
SELECT d.id, 'movie', x.tmdb_id, x.title, x.image_url, (row_number() OVER (ORDER BY x.best_order, x.title))::int
FROM public.curated_drawers d
CROSS JOIN (
  SELECT n.tmdb_id,
         (array_agg(n.title ORDER BY (n.person_name IS NULL) DESC, c.sort_order))[1] AS title,
         (array_agg(n.image_url ORDER BY (n.person_name IS NULL) DESC, c.sort_order))[1] AS image_url,
         min(c.sort_order) AS best_order
  FROM public.oscar_nominees n JOIN public.oscar_categories c ON c.id = n.category_id
  WHERE n.tmdb_id IS NOT NULL AND n.title IS NOT NULL
  GROUP BY n.tmdb_id
) x
WHERE d.slug = 'oscar-2027'
ON CONFLICT DO NOTHING;