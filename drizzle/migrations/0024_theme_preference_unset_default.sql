ALTER TABLE public.profiles ALTER COLUMN theme_preference DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN theme_preference DROP DEFAULT;
UPDATE public.profiles SET theme_preference = NULL WHERE theme_preference = 'light';