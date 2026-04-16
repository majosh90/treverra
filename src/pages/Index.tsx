import { useState } from "react";
import { DestinationAutocomplete, type AirportSelection } from "@/components/DestinationAutocomplete";

const Index = () => {
  const [selected, setSelected] = useState<AirportSelection | null>(null);

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 pt-16">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Treverra</h1>
      <p className="mt-1 text-sm text-muted-foreground">Flights, in reverse.</p>

      <div className="mt-8 w-full max-w-md">
        <label className="mb-2 block text-sm font-medium text-foreground">
          Destination
        </label>
        <DestinationAutocomplete value={selected} onChange={setSelected} />
        {selected && (
          <p className="mt-3 text-sm text-muted-foreground">
            Selected: {selected.city} ({selected.iata_code}) — {selected.country}
          </p>
        )}
      </div>
    </div>
  );
};

export default Index;
