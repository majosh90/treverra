interface ComparisonBannerProps {
  homeCity: string;
  destinationCity: string;
  price: number;
}

export function ComparisonBanner({
  homeCity,
  destinationCity,
  price,
}: ComparisonBannerProps) {
  return (
    <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
      Direct from{" "}
      <span className="font-medium text-foreground">{homeCity}</span> to{" "}
      <span className="font-medium text-foreground">{destinationCity}</span>:
      from{" "}
      <span className="font-semibold text-foreground">${price}</span>{" "}
      <span className="text-xs">(recent low)</span>
    </div>
  );
}
