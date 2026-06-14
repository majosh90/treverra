import { cn } from "@/lib/utils";

interface ToggleChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
  size?: "default" | "sm";
}

/** A pill toggle used for interests and months. */
export function ToggleChip({ label, selected, onClick, size = "default" }: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "rounded-full border transition-colors",
        size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-accent",
      )}
    >
      {label}
    </button>
  );
}
