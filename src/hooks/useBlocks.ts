import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/utils";

export interface BlockedUser {
  id: string;
  username: string | null;
  handle: string | null;
  avatar_url: string | null;
  blocked_at: string;
}

/** Bloqueio entre usuários (migration 0049). */
export function useBlocks() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const key = ["blocked-users", user?.id];

  const blocked = useQuery({
    queryKey: key,
    enabled: !!user?.id,
    queryFn: async (): Promise<BlockedUser[]> => {
      const { data, error } = await supabase.rpc("my_blocked_users");
      if (error) throw error;
      return (data ?? []) as BlockedUser[];
    },
  });

  const refreshSocial = () => {
    for (const k of ["blocked-users", "friends", "pending-requests", "sent-requests", "notification-pending", "notifications", "received-recommendations"]) {
      queryClient.invalidateQueries({ queryKey: [k] });
    }
  };

  const block = useMutation({
    mutationFn: async (target: { id: string; username?: string | null }) => {
      const { error } = await supabase.rpc("block_user", { _user: target.id });
      if (error) throw error;
      return target;
    },
    onSuccess: (target) => {
      toast({ title: "Bloqueio feito", description: `${target.username || "Essa pessoa"} não te encontra mais. Para desfazer: Perfil › Pessoas bloqueadas.` });
      refreshSocial();
    },
    onError: (error) => toast({ title: "Não foi possível bloquear", description: errorMessage(error), variant: "destructive" }),
  });

  const unblock = useMutation({
    mutationFn: async (target: { id: string; username?: string | null }) => {
      const { error } = await supabase.rpc("unblock_user", { _user: target.id });
      if (error) throw error;
      return target;
    },
    onSuccess: (target) => {
      toast({ title: "Desbloqueio feito", description: "Para voltarem a ser amigos, é preciso um novo pedido." });
      refreshSocial();
    },
    onError: (error) => toast({ title: "Não foi possível desbloquear", description: errorMessage(error), variant: "destructive" }),
  });

  return { blocked: blocked.data ?? [], blockedLoading: blocked.isLoading, block, unblock };
}
