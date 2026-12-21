/** Abas da tela Gavettas, guardadas no endereço como ?aba=. */
export type DrawersTab = "minhas" | "seguindo" | "explorar";

export function toDrawersTab(value: string | null | undefined): DrawersTab {
  return value === "seguindo" || value === "explorar" ? value : "minhas";
}
