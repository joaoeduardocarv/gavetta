import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { supabase } from "@/integrations/supabase/client";
import { allowedTheme, EXTRA_THEMES } from "@/lib/premiumVisuals";

export function ProfileThemeSync() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { isPremium, isLoading } = useIsPremium();
  const { enabled, isLoading: flagLoading } = useGavettaPlusEnabled();
  const preference = useQuery({
    queryKey: ["profile-theme", user?.id], enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase.from("profiles").select("theme_preference").eq("id", user.id).single();
      if (error) throw error;
      return data.theme_preference;
    },
  });
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme !== "light");
  }, [theme]);
  useEffect(() => {
    if (isLoading || flagLoading) return;
    if (user && preference.isSuccess && !preference.data && theme && !EXTRA_THEMES.some(value => value === theme)) {
      void supabase.from("profiles").update({ theme_preference: theme === "light" ? "light" : "dark" }).eq("id", user.id);
    } else if (user && preference.data) setTheme(allowedTheme(preference.data, isPremium, enabled));
    else if (!user && EXTRA_THEMES.some(value => value === theme)) setTheme("dark");
  }, [user?.id, preference.data, isPremium, isLoading, enabled, flagLoading, setTheme]);
  return null;
}