import { Link } from "react-router-dom";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { canRenderAd } from "@/lib/premiumVisuals";

export function AdSlot({ placement }: { placement: "feed" | "trending" | "title" }) {
  const { isPremium, isLoading } = useIsPremium();
  const { enabled } = useGavettaPlusEnabled();
  // No provider is connected yet. Keep the slot entirely absent, including spacing.
  const ad = null;
  if (!canRenderAd(isPremium, isLoading, Boolean(ad))) return null;
  return <aside data-ad-placement={placement} aria-label="Publicidade">
    {ad}
    {enabled && <Link to="/gavetta-plus" className="text-xs text-muted-foreground underline underline-offset-4">Remover anúncios</Link>}
  </aside>;
}