import { useQuery } from "@tanstack/react-query";
import { fetchBillingQuote } from "@/lib/billing";

/** Preço do anual e vagas de fundador. Só consulta com sessão (a função exige login). */
export function useBillingQuote(enabled: boolean) {
  return useQuery({
    queryKey: ["billing-quote"],
    queryFn: fetchBillingQuote,
    enabled,
    staleTime: 60_000,
  });
}
