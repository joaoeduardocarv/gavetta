import { z } from "npm:zod@3";
import {
  authenticate,
  BillingError,
  cancelSubscriptionsBeforeDeletion,
  handler,
  json,
} from "../_shared/billing/service.ts";

// Auditoria S4 (LGPD art. 18, VI): o próprio usuário exclui a conta.
// Ordem exigida pelo AGENTS.md: cancelar cobranças recorrentes primeiro e
// abortar se o provedor falhar, para nunca deixar cobrança ativa sem conta.
const schema = z.object({ confirm: z.literal("EXCLUIR") });
const AVATAR_BUCKET = "avatars";

Deno.serve(handler(async (req) => {
  const { service, user } = await authenticate(req);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new BillingError(400, 'Digite EXCLUIR para confirmar.');

  const { data: isAdmin, error: roleError } = await service.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (roleError) throw roleError;
  if (isAdmin === true) {
    throw new BillingError(403, "Contas de administrador não podem ser excluídas pelo app.");
  }

  // 1. Cobranças: qualquer falha aqui interrompe a exclusão.
  await cancelSubscriptionsBeforeDeletion(service, user.id);

  // 2. Dados sem chave estrangeira para o usuário.
  const { error: purgeError } = await service.rpc("delete_user_personal_data", { _user_id: user.id });
  if (purgeError) throw purgeError;

  // 3. Arquivos do avatar (pasta <uid>/ no bucket público).
  const { data: files, error: listError } = await service.storage.from(AVATAR_BUCKET).list(user.id, { limit: 1000 });
  if (listError) throw listError;
  if (files && files.length > 0) {
    const { error: removeError } = await service.storage
      .from(AVATAR_BUCKET)
      .remove(files.map((file) => `${user.id}/${file.name}`));
    if (removeError) throw removeError;
  }

  // 4. Login e todo o resto (perfil, gavetas, amizades, notificações...)
  //    via ON DELETE CASCADE.
  const { error: deleteError } = await service.auth.admin.deleteUser(user.id);
  if (deleteError) throw deleteError;

  return json({ ok: true });
}));
