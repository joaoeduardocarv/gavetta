ALTER POLICY "Users can create their own drawers"
ON public.user_custom_drawers
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND public.is_premium(auth.uid())
);