import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Calendar } from "@/components/ui/calendar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HALF_HOUR_OPTIONS,
  arWallTimeToUtcIso,
  formatArDateTime,
  partsFromIso,
} from "@/lib/posts/schedule";

type Props = {
  /** Existing published_at, used to prefill when rescheduling. */
  publishedAt: string | null;
  title: string;
  description?: string;
  confirmLabel: string;
  onConfirm: (iso: string) => Promise<void> | void;
  trigger: (open: () => void) => ReactNode;
};

function defaults(publishedAt: string | null): { day: Date | undefined; time: string } {
  if (publishedAt && new Date(publishedAt).getTime() > Date.now()) {
    return partsFromIso(publishedAt);
  }
  return { day: undefined, time: "09:00" };
}

export function SchedulePostDialog({
  publishedAt,
  title,
  description,
  confirmLabel,
  onConfirm,
  trigger,
}: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const init = defaults(publishedAt);
  const [day, setDay] = useState<Date | undefined>(init.day);
  const [time, setTime] = useState<string>(init.time);

  const reset = () => {
    const d = defaults(publishedAt);
    setDay(d.day);
    setTime(d.time);
  };

  const iso = day ? arWallTimeToUtcIso(day, time) : null;
  const isFuture = iso ? new Date(iso).getTime() > Date.now() : false;
  const canConfirm = Boolean(iso) && isFuture && !busy;

  // Disable calendar days before today (local). The instant check below is the
  // real future-only guard (catches an earlier-today time).
  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);

  const handleConfirm = async () => {
    if (!iso || !isFuture) return;
    setBusy(true);
    try {
      await onConfirm(iso);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {trigger(() => {
        reset();
        setOpen(true);
      })}
      <AlertDialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>
              {description ??
                "Pick a future date and time. The post stays hidden until then, and goes live automatically. Times are Argentina (ART)."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="flex flex-col sm:flex-row gap-4">
            <div className="rounded-md border border-border">
              <Calendar
                mode="single"
                selected={day}
                onSelect={setDay}
                disabled={{ before: todayMidnight }}
                initialFocus
              />
            </div>
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Time (ART)</label>
                <Select value={time} onValueChange={setTime}>
                  <SelectTrigger className="h-11">
                    <SelectValue placeholder="Select a time" />
                  </SelectTrigger>
                  <SelectContent className="max-h-64">
                    {HALF_HOUR_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-md bg-muted/50 p-3 text-sm">
                {!day ? (
                  <span className="text-muted-foreground">Choose a date to schedule.</span>
                ) : !isFuture ? (
                  <span className="text-destructive">
                    That time is in the past. Pick a later time — or use Publish to go live now.
                  </span>
                ) : (
                  <>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      Will publish
                    </div>
                    <div className="font-medium">{formatArDateTime(iso!)}</div>
                  </>
                )}
              </div>
            </div>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleConfirm();
              }}
              disabled={!canConfirm}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
