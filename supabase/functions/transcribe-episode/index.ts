const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// A importação por link foi retirada do app em 22/12/2026 (docs/plano-revisao.md, Dia 1).
// Esta função continua publicada só para responder com clareza a chamadas antigas:
// não lê links, não chama IA e não gasta créditos. O código anterior está na branch
// `arquivo/importacao-v0`.
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return new Response(
    JSON.stringify({ code: "FEATURE_DISABLED", error: "A importação por link foi desativada." }),
    { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
