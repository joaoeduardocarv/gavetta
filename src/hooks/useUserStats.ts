import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { UserStatsResponse } from "@/lib/statsCalculations";

export function getCurrentBrazilYear(): number {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
  }).format(new Date());
  return Number(formatted) || new Date().getFullYear();
}

export function useUserStats(year: number | null, enabled = true) {
  const { user } = useAuth();

  return useQuery<UserStatsResponse>({
    queryKey: ["user-stats", user?.id, year],
    enabled: Boolean(user?.id) && enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_user_stats", {
        _year: year ?? undefined,
      });
      if (error) throw error;
      return data as unknown as UserStatsResponse;
    },
  });
}