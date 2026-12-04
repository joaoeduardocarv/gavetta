import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { useAuth } from "@/hooks/useAuth";

export function usePublicPremiumStatus(ids: string[]) {
  const { enabled } = useGavettaPlusEnabled();
  const { user } = useAuth();
  const userIds = [...new Set(ids)].sort().slice(0, 100);
  return useQuery({
    queryKey: ["public-premium-status", user?.id, userIds],
    enabled: enabled && userIds.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_users_premium_status", { _user_ids: userIds });
      if (error) throw error;
      return Object.fromEntries((data ?? []).map(row => [row.user_id, row.is_premium]));
    },
  });
}