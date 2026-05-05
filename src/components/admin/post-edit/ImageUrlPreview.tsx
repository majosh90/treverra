import { useState } from "react";
import { ImageOff } from "lucide-react";

export function ImageUrlPreview({ url }: { url: string }) {
  const [errored, setErrored] = useState(false);

  // Reset error state when url changes
  // (key on the img below would also do it, but useState lifecycle is fine here)
  if (!url) return null;

  let valid = false;
  try {
    new URL(url);
    valid = true;
  } catch {
    valid = false;
  }
  if (!valid) return null;

  if (errored) {
    return (
      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
        <ImageOff className="h-3.5 w-3.5" />
        Image failed to load
      </div>
    );
  }

  return (
    <img
      key={url}
      src={url}
      alt=""
      onError={() => setErrored(true)}
      className="mt-2 h-20 w-20 rounded-md object-cover border border-border"
    />
  );
}
