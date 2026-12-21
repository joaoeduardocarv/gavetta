import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export type ExploreSort = "popular" | "recent";

export interface ExploreDrawer {
  id: string;
  slug: string;
  name: string;
  owner: { username: string | null; avatar_url: string | null } | null;
  item_count: number;
  like_count: number;
  follow_count: number;
  is_owner: boolean;
  liked: boolean;
  following: boolean;
  posters: string[];
}

export interface FollowedDrawer {
  id: string;
  slug: string;
  name: string;
  owner: { username: string | null; avatar_url: string | null } | null;
  items: Array<{ production_id: string; poster_url: string | null }>;
}

export type DrawerReaction = "like" | "follow";

const EXPLORE_KEY = "explore-drawers";
const FOLLOWED_KEY = "followed-drawers";

/** Gavetas públicas para o Explorar (só usuários logados). */
export function useExploreDrawers(sort: ExploreSort, limit = 24) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [EXPLORE_KEY, sort, limit, user?.id],
    enabled: !!user,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("explore_public_drawers", { _sort: sort, _limit: limit });
      if (error) throw error;
      return (data ?? []) as unknown as ExploreDrawer[];
    },
  });
}

/** Gavetas de outras pessoas que o usuário segue e ainda pode ver. */
export function useFollowedDrawers(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [FOLLOWED_KEY, user?.id],
    enabled: enabled && !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_followed_drawers");
      if (error) throw error;
      return (data ?? []) as unknown as FollowedDrawer[];
    },
  });
}

/** Curtir/descurtir ou seguir/deixar de seguir uma gaveta. */
export function useDrawerReaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ drawerId, kind, on }: { drawerId: string; kind: DrawerReaction; on: boolean }) => {
      if (!user) throw new Error("Entre na sua conta para curtir e seguir gavettas.");
      const table = kind === "like" ? "drawer_likes" : "drawer_follows";
      const { error } = on
        ? await supabase.from(table).insert({ user_id: user.id, drawer_id: drawerId })
        : await supabase.from(table).delete().eq("drawer_id", drawerId).eq("user_id", user.id);
      // 23505: já existia (clique duplo); não é erro para o usuário.
      if (error && error.code !== "23505") throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["drawer-page"] });
      void queryClient.invalidateQueries({ queryKey: [EXPLORE_KEY] });
      void queryClient.invalidateQueries({ queryKey: [FOLLOWED_KEY] });
    },
  });
}

/** Moderação: só admin oculta ou volta a mostrar uma gaveta no Explorar. */
export function useSetDrawerHidden() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ drawerId, hidden }: { drawerId: string; hidden: boolean }) => {
      const { error } = await supabase.rpc("admin_set_drawer_hidden", { _drawer_id: drawerId, _hidden: hidden });
      if (error) throw error;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["drawer-page"] });
      void queryClient.invalidateQueries({ queryKey: [EXPLORE_KEY] });
    },
  });
}

export function countLabel(n: number, one: string, many: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
}
