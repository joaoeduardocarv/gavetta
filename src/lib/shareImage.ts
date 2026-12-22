/**
 * Abre a folha de compartilhamento do sistema com a imagem (iPhone e Android)
 * e, quando não dá, baixa o arquivo.
 *
 * - Envia só o arquivo (e o título). Com texto ou link junto, o iPhone costuma
 *   mandar só o link para o Instagram, e a imagem não vai para o Story.
 * - O Safari só abre a folha logo depois de um toque. Se a imagem demorou e o
 *   toque "venceu" (NotAllowedError), devolve "needs_tap" para a tela pedir um
 *   novo toque, em vez de mostrar erro.
 */
export type ShareOutcome = "shared" | "cancelled" | "downloaded" | "needs_tap";

type ShareNavigator = Pick<Navigator, "share" | "canShare">;

export function fileSafeName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "story";
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareImageFile(
  file: File,
  title: string,
  nav: ShareNavigator | undefined = typeof navigator !== "undefined" ? navigator : undefined,
): Promise<ShareOutcome> {
  const canShareFile = !!nav?.share && !!nav.canShare && (() => {
    try { return nav.canShare!({ files: [file] }); } catch { return false; }
  })();
  if (canShareFile) {
    try {
      await nav!.share({ files: [file], title });
      return "shared";
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "needs_tap";
      // Outro erro do sistema: cai para o download.
    }
  }
  downloadBlob(file, file.name);
  return "downloaded";
}
