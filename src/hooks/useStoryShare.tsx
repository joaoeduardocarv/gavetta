import { useState, useCallback, createElement } from "react";
import { useToast } from "@/hooks/use-toast";
import { ToastAction, type ToastActionElement } from "@/components/ui/toast";
import { buildShareUrl, generateRetrospectiveImage, generateStoryImage, type RetrospectiveStoryData, type StoryShareContent } from "@/lib/storyImage";
import { downloadBlob, fileSafeName, shareImageFile, type ShareOutcome } from "@/lib/shareImage";
import { trackEvent } from "@/hooks/useAnalytics";
import { withUtm } from "@/lib/funnel";

export type { RetrospectiveStoryData } from "@/lib/storyImage";

export function useStoryShare() {
  const [isGenerating, setIsGenerating] = useState(false);
  const { toast } = useToast();

  /**
   * Compartilha a imagem pronta. Se o Safari recusar porque o toque "venceu"
   * enquanto a imagem era gerada, mostra um botão "Compartilhar" (novo toque)
   * e, se ainda assim falhar, baixa a imagem.
   */
  const deliver = useCallback(async (
    file: File,
    title: string,
    messages: { shared: { title: string; description: string }; downloaded: { title: string; description: string } },
  ) => {
    const report = (outcome: ShareOutcome) => {
      // Funil: quantos stories saem de fato (o story é o principal canal de aquisição).
      if (outcome === "shared" || outcome === "downloaded") trackEvent("story_share", { kind: file.name.includes("retrospectiva") ? "retrospectiva" : "titulo", outcome });
      if (outcome === "shared") toast(messages.shared);
      if (outcome === "downloaded") toast(messages.downloaded);
    };
    const outcome = await shareImageFile(file, title);
    if (outcome !== "needs_tap") return report(outcome);

    toast({
      title: "Imagem pronta",
      description: "Toque em Compartilhar para escolher o Instagram.",
      duration: 15000,
      action: createElement(ToastAction, {
        altText: "Compartilhar",
        onClick: async () => {
          const again = await shareImageFile(file, title);
          if (again === "needs_tap") {
            downloadBlob(file, file.name);
            return report("downloaded");
          }
          report(again);
        },
      }, "Compartilhar") as unknown as ToastActionElement,
    });
  }, [toast]);

  const shareRetrospectiveToStory = useCallback(async (data: RetrospectiveStoryData) => {
    setIsGenerating(true);
    try {
      const imageBlob = await generateRetrospectiveImage(data);
      if (!imageBlob) throw new Error('Falha ao gerar imagem da retrospectiva');
      const file = new File([imageBlob], `gavetta-retrospectiva-${fileSafeName(data.periodLabel)}.png`, { type: 'image/png' });
      await deliver(file, `Minha retrospectiva ${data.periodLabel} · Gavetta`, {
        shared: { title: "Retrospectiva pronta!", description: "Escolha o Instagram e publique nos Stories." },
        downloaded: { title: "Retrospectiva baixada!", description: "Abra o Instagram e adicione a imagem aos seus Stories." },
      });
    } catch (error) {
      console.error('Erro ao compartilhar retrospectiva:', error);
      toast({ title: "Erro ao gerar retrospectiva", description: "Tente novamente em instantes.", variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  }, [deliver, toast]);

  const shareToStory = useCallback(async (content: StoryShareContent) => {
    setIsGenerating(true);
    // O link copiado leva a origem (utm) para o GA4; o endereço impresso na imagem continua curto.
    const shareUrl = withUtm(buildShareUrl(content), "story_titulo");

    // Copia o link já no toque (o Instagram não recebe link junto da imagem).
    let clipboardOk = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        clipboardOk = true;
      }
    } catch {
      clipboardOk = false;
    }

    try {
      const imageBlob = await generateStoryImage(content);
      if (!imageBlob) throw new Error('Falha ao gerar imagem');
      const file = new File([imageBlob], `gavetta-${fileSafeName(content.title)}.png`, { type: 'image/png' });
      const linkHint = clipboardOk
        ? "Link copiado: cole no adesivo \"Link\" do Instagram para deixar clicável."
        : "Use o adesivo \"Link\" do Instagram com o endereço que aparece no Story.";
      await deliver(file, `${content.title} - Gavetta`, {
        shared: { title: "Story pronto!", description: linkHint },
        downloaded: { title: "Imagem baixada!", description: `Abra o Instagram e adicione a imagem aos Stories. ${linkHint}` },
      });
    } catch (error) {
      console.error('Erro ao compartilhar:', error);
      toast({ title: "Erro ao compartilhar", description: "Tente novamente em instantes.", variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  }, [deliver, toast]);

  return {
    shareToStory,
    shareRetrospectiveToStory,
    isGenerating,
  };
}
