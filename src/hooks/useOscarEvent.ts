import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { OSCAR_YEAR, type OscarEdition } from "@/lib/oscarEvent";

export interface OscarBoardPick {
  category_id: string;
  category: string;
  is_major: boolean;
  title: string | null;
  sub: string | null;
  image: string | null;
  kind: string | null;
  hit: boolean;
}

export interface OscarBoardParticipant {
  username: string | null;
  avatar_url: string | null;
  is_me: boolean;
  picks_count: number;
  completed: boolean;
  points: number | null;
  major_points: number | null;
  picks: OscarBoardPick[] | null;
}

export interface OscarBoard {
  status: string;
  mode: string;
  locks_at: string | null;
  revealed: boolean;
  winners_marked: number;
  participants: OscarBoardParticipant[];
}

export const OSCAR_EDITION_KEY = "oscar-edition";

/**
 * Edição do Meu Oscar visível para o usuário. Em rascunho só admin recebe a
 * linha (RLS); para os demais vem null e nenhum atalho aparece.
 */
export function useOscarEdition(year: number = OSCAR_YEAR) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [OSCAR_EDITION_KEY, year, user?.id],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("oscar_editions")
        .select("id,year,ceremony_date,mode,status,locks_at")
        .eq("year", year)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as OscarEdition | null;
    },
  });
}

/** Bolão automático entre amigos (palpites e pontos só depois da trava). */
export function useOscarBoard(editionId: string | null | undefined) {
  return useQuery({
    queryKey: ["oscar-board", editionId],
    enabled: !!editionId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("oscar_friends_board", { _edition_id: editionId! });
      if (error) throw error;
      return (data ?? null) as unknown as OscarBoard | null;
    },
  });
}
