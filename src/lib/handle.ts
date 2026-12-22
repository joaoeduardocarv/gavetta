// Regras do @ (handle). As mesmas do cadastro (Auth.tsx e o gatilho handle_new_user)
// e da migration 0047, que valida no banco quando o @ é alterado.
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;

// @s que poderiam se passar pelo próprio Gavetta. Só valem para @s novos.
export const RESERVED_HANDLES = new Set([
  "admin", "administrador", "administracao", "gavetta", "gavettaplus", "gavetta_plus",
  "suporte", "ajuda", "oficial", "moderador", "moderacao", "sistema", "equipe", "contato",
]);

/** Tira o @ do começo, espaços e deixa minúsculo. */
export function cleanHandleInput(value: string): string {
  return value.trim().replace(/^@+/, "").toLowerCase();
}

/** Mensagem de erro em português, ou null se o @ é válido. */
export function handleError(value: string): string | null {
  const handle = cleanHandleInput(value);
  if (handle.length < HANDLE_MIN) return `O @ deve ter pelo menos ${HANDLE_MIN} caracteres.`;
  if (handle.length > HANDLE_MAX) return `O @ deve ter no máximo ${HANDLE_MAX} caracteres.`;
  if (!/^[a-z0-9_]+$/.test(handle)) return "O @ só pode ter letras sem acento, números e _.";
  if (RESERVED_HANDLES.has(handle)) return "Esse @ é reservado. Escolha outro.";
  return null;
}

/** Endereço do perfil público. Usa o @, que é único (o nome pode se repetir). */
export function publicProfilePath(handle: string): string {
  return `/u/${encodeURIComponent(handle)}`;
}
