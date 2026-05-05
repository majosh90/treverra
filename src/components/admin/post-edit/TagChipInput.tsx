import { useState, type KeyboardEvent, type ClipboardEvent } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface TagChipInputProps {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  placeholder?: string;
}

const normalize = (s: string) => s.trim().toLowerCase();

function mergeUnique(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing);
  const out = [...existing];
  for (const tag of incoming) {
    if (!tag) continue;
    if (seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
  }
  return out;
}

export function TagChipInput({
  value,
  onChange,
  disabled,
  placeholder = "Add a tag…",
}: TagChipInputProps) {
  const [buffer, setBuffer] = useState("");

  const commit = (raw: string) => {
    const parts = raw.split(/[,\n]/).map(normalize).filter(Boolean);
    if (parts.length === 0) {
      setBuffer("");
      return;
    }
    const merged = mergeUnique(value, parts);
    if (merged.length !== value.length) onChange(merged);
    setBuffer("");
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commit(buffer);
      return;
    }
    if (e.key === "Backspace" && buffer === "" && value.length > 0) {
      e.preventDefault();
      onChange(value.slice(0, -1));
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (text.includes(",") || text.includes("\n")) {
      e.preventDefault();
      commit(buffer + text);
    }
  };

  const removeAt = (i: number) => {
    const next = value.slice(0, i).concat(value.slice(i + 1));
    onChange(next);
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((tag, i) => (
            <Badge
              key={`${tag}-${i}`}
              variant="secondary"
              className="h-9 pl-3 pr-1 gap-1 text-sm font-normal"
            >
              <span className="truncate max-w-[180px]">{tag}</span>
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                disabled={disabled}
                onClick={() => removeAt(i)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-background/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <Input
        value={buffer}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) {
            commit(buffer + v);
          } else {
            setBuffer(v);
          }
        }}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={() => {
          if (buffer.trim()) commit(buffer);
        }}
        disabled={disabled}
        placeholder={placeholder}
        className="h-11"
      />
    </div>
  );
}
