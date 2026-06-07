import { MapPin, PlaneLanding, Route } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Step {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    icon: MapPin,
    title: "Pick where you want to go",
    body: "Start from the destination, not the departure board. Tell us where you're headed — or browse the trove for ideas.",
  },
  {
    icon: PlaneLanding,
    title: "See the cheapest ways in",
    body: "We surface the gateway cities and dates that get you there for less, even when they aren't the obvious airport.",
  },
  {
    icon: Route,
    title: "Build the trip from there",
    body: "Day trips, rail hops, side quests. The way in is just the start — our guides cover what's worth doing next.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works-heading" className="mx-auto w-full max-w-6xl px-4">
      <h2 id="how-it-works-heading" className="text-2xl font-medium text-foreground">
        How it works
      </h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {STEPS.map((step) => (
          <div key={step.title} className="rounded-lg border border-border bg-card p-5">
            <step.icon className="h-6 w-6 text-primary" aria-hidden />
            <h3 className="mt-3 font-medium text-foreground">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
