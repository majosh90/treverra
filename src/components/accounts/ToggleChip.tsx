import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface ToggleChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
  size?: "default" | "sm";
  Icon?: LucideIcon;
}

/** A pill toggle used for interests (with optional icon) and months. */
export function ToggleChip({ label, selected, onClick, size = "default", Icon }: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border transition-colors",
        size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-accent",
      )}
    >
      {Icon && <Icon className={cn(size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4")} aria-hidden />}
      {label}
    </button>
  );
}
