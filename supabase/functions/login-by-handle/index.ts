import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.23.8";

// Signs in with @handle + password without ever returning the account e-mail.
const Body = z.object({
  handle: z.string().trim().min(1).max(40).regex(/^@?[a-zA-Z0-9._]+$/),
  password: z.string().min(1).max(200),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: "invalid_credentials" }, 400);
  const handle = parsed.data.handle.replace(/^@/, "").toLowerCase();

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const svc = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
  const { data: email } = await svc.rpc("get_email_by_handle", { _handle: handle });
  if (!email) return json({ error: "invalid_credentials" }, 401);

  const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email: String(email), password: parsed.data.password });
  if (error || !data.session) {
    const code = error?.message === "Email not confirmed" ? "email_not_confirmed" : "invalid_credentials";
    return json({ error: code }, 401);
  }
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
});
