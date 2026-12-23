const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

// Signs in with @handle + password without ever returning the account e-mail.
const Body = z.object({
  handle: z.string().trim().min(1).max(40).regex(/^@?[a-zA-Z0-9._]+$/),
  password: z.string().min(1).max(200),
});

// Auditoria S6: todas as tentativas saem do IP desta função, então o limite
// por IP do Supabase Auth não protege. Limitamos por conta e por IP de origem.
const WINDOW_SECONDS = 15 * 60;
const MAX_PER_HANDLE = 10;
const MAX_PER_IP = 30;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sha256Hex(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "unknown";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "invalid_credentials" }, 400);
  const handle = parsed.data.handle.replace(/^@/, "").toLowerCase();

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const svc = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

  const handleKey = `handle:${await sha256Hex(handle)}`;
  const ipKey = `ip:${await sha256Hex(clientIp(req))}`;
  const [handleCheck, ipCheck] = await Promise.all([
    svc.rpc("consume_login_attempt", { _key_hash: handleKey, _max: MAX_PER_HANDLE, _window_seconds: WINDOW_SECONDS }),
    svc.rpc("consume_login_attempt", { _key_hash: ipKey, _max: MAX_PER_IP, _window_seconds: WINDOW_SECONDS }),
  ]);
  if (handleCheck.error || ipCheck.error) {
    // Falha aberta: um problema no contador não pode impedir todos de entrar.
    console.error("login-by-handle: rate limit check failed", handleCheck.error?.code ?? ipCheck.error?.code);
  } else if (handleCheck.data === false || ipCheck.data === false) {
    return json({ error: "too_many_attempts" }, 429);
  }

  const { data: email } = await svc.rpc("get_email_by_handle", { _handle: handle });
  if (!email) return json({ error: "invalid_credentials" }, 401);

  const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: String(email), password: parsed.data.password });
  if (error || !data.session) {
    const code = error?.message === "Email not confirmed" ? "email_not_confirmed" : "invalid_credentials";
    return json({ error: code }, 401);
  }
  await svc.rpc("reset_login_attempts", { _key_hash: handleKey });
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
