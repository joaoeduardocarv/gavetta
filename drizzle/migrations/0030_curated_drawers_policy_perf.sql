DROP POLICY "Premium members read published curated drawers" ON public.curated_drawers;
DROP POLICY "Admins manage curated drawers" ON public.curated_drawers;
DROP POLICY "Premium members read curated items" ON public.curated_drawer_items;
DROP POLICY "Admins manage curated items" ON public.curated_drawer_items;

CREATE POLICY "Read curated drawers" ON public.curated_drawers FOR SELECT TO authenticated
  USING ((is_published AND (select public.is_premium((select auth.uid())))) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert curated drawers" ON public.curated_drawers FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update curated drawers" ON public.curated_drawers FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete curated drawers" ON public.curated_drawers FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE POLICY "Read curated items" ON public.curated_drawer_items FOR SELECT TO authenticated
  USING (drawer_id IN (SELECT id FROM public.curated_drawers));
CREATE POLICY "Admins insert curated items" ON public.curated_drawer_items FOR INSERT TO authenticated
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update curated items" ON public.curated_drawer_items FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete curated items" ON public.curated_drawer_items FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));