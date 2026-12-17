import { Link } from "react-router-dom";
import { Loader2, Lock, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CustomDrawerCreateActionProps {
  enabled: boolean;
  isPremium: boolean;
  isLoading: boolean;
  onCreate: () => void;
}

export function CustomDrawerCreateAction({
  enabled,
  isPremium,
  isLoading,
  onCreate,
}: CustomDrawerCreateActionProps) {
  if (enabled && isLoading) {
    return (
      <Button size="sm" variant="outline" disabled aria-label="Verificando acesso ao Gavetta+">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
        Nova
      </Button>
    );
  }

  if (enabled && !isPremium) {
    return (
      <Button asChild size="sm" variant="outline" title="Criar gavettas personalizadas com o Gavetta+">
        <Link to="/gavetta-plus" aria-label="Criar gavettas personalizadas com o Gavetta+">
          <Lock className="mr-2 h-4 w-4" aria-hidden="true" />
          Nova
        </Link>
      </Button>
    );
  }

  return (
    <Button size="sm" variant="outline" onClick={onCreate}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Nova
    </Button>
  );
}
