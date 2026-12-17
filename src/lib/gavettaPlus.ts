import { useIsAdmin } from "@/hooks/useIsAdmin";

/**
 * Flag global de lançamento do Gavetta+.
 * Ativa na prévia para revisão completa; o site publicado só muda após uma publicação.
 * Antes de publicar comercialmente, concluir o checklist e trocar a cobrança para produção.
 */
export const GAVETTA_PLUS_ENABLED = true;

export function useGavettaPlusEnabled() {
  const { isAdmin, loading } = useIsAdmin();
  const enabled = GAVETTA_PLUS_ENABLED || isAdmin;
  return {
    enabled,
    isLoading: GAVETTA_PLUS_ENABLED ? false : loading,
  };
}