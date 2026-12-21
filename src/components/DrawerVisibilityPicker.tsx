import { Link } from "react-router-dom";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { DRAWER_VISIBILITY_OPTIONS, type DrawerVisibility } from "@/lib/drawerVisibility";

interface DrawerVisibilityPickerProps {
  value: DrawerVisibility;
  onChange: (value: DrawerVisibility) => void;
  /** Pode escolher "Pública" (Gavetta+). Sem o plano, a opção aparece com convite. */
  canPublish: boolean;
  disabled?: boolean;
  idPrefix?: string;
}

export function DrawerVisibilityPicker({ value, onChange, canPublish, disabled, idPrefix = "visibility" }: DrawerVisibilityPickerProps) {
  return (
    <div className="space-y-2">
      <Label id={`${idPrefix}-label`} className="text-sm font-semibold">Quem vê</Label>
      <RadioGroup
        aria-labelledby={`${idPrefix}-label`}
        value={value}
        onValueChange={(v) => onChange(v as DrawerVisibility)}
        className="gap-2"
        disabled={disabled}
      >
        {DRAWER_VISIBILITY_OPTIONS.map((option) => {
          const locked = option.plusOnly && !canPublish && value !== option.value;
          const Icon = option.icon;
          const id = `${idPrefix}-${option.value}`;
          return (
            <Label
              key={option.value}
              htmlFor={id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                value === option.value ? "border-primary bg-primary/5" : "border-border hover:bg-accent/5",
                locked && "cursor-not-allowed opacity-70",
              )}
            >
              <RadioGroupItem id={id} value={option.value} disabled={locked || disabled} />
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span className="flex-1 space-y-0.5">
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="block text-xs font-normal text-muted-foreground">{option.description}</span>
              </span>
              {option.plusOnly && !canPublish && (
                <span className="text-xs font-medium text-accent">Gavetta+</span>
              )}
            </Label>
          );
        })}
      </RadioGroup>
      {!canPublish && (
        <p className="text-xs text-muted-foreground">
          Gavettas públicas, com link para qualquer pessoa, fazem parte do{" "}
          <Link to="/gavetta-plus" className="font-medium text-accent underline-offset-2 hover:underline">Gavetta+</Link>.
        </p>
      )}
    </div>
  );
}
