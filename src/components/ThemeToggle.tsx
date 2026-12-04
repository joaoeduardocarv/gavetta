import { Moon, Sun, Palette, Check } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { useIsPremium } from "@/hooks/useIsPremium";
import { useGavettaPlusEnabled } from "@/lib/gavettaPlus";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { ProfileTheme } from "@/lib/premiumVisuals";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const { isPremium } = useIsPremium();
  const { enabled } = useGavettaPlusEnabled();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const choose = async (value: ProfileTheme) => {
    if (saving) return;
    setSaving(true);
    if (user) {
      const { error } = await supabase.from("profiles").update({ theme_preference: value }).eq("id", user.id);
      if (error) {
        toast({ title: "Não foi possível salvar o tema", description: "Tente novamente em instantes.", variant: "destructive" });
        setSaving(false);
        return;
      }
      queryClient.setQueryData(["profile-theme", user.id], value);
    }
    setTheme(value);
    setSaving(false);
  };
  if (enabled && isPremium) return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={saving} aria-label="Escolher tema" className="gap-2"><Palette className="h-4 w-4" />Tema</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {([
          ["light", "Claro"], ["dark", "Escuro"], ["cinema-noir", "Cinema Noir"],
          ["technicolor", "Technicolor"], ["cine-marrocos", "Cine Marrocos"],
        ] as [ProfileTheme, string][]).map(([value, label]) => (
          <DropdownMenuItem key={value} onSelect={() => void choose(value)} className="gap-2">
            <span className={`theme-swatch theme-swatch-${value}`} aria-hidden="true" />
            <span className="flex-1">{label}</span>{theme === value && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <Button
      variant="ghost"
      size="icon"
      disabled={saving}
      onClick={() => void choose(theme === "light" ? "dark" : "light")}
      className="h-9 w-9"
    >
      <Sun className="h-5 w-5 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute h-5 w-5 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      <span className="sr-only">Alternar tema</span>
    </Button>
  );
}
