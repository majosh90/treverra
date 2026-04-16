import { useState, useCallback } from "react";
import { SearchForm, type SearchParams } from "@/components/SearchForm";
import { SearchResults } from "@/components/SearchResults";

const Index = () => {
  const [searchParams, setSearchParams] = useState<SearchParams | null>(null);

  const handleSearch = useCallback((params: SearchParams) => {
    setSearchParams(params);
  }, []);

  const handleClearRegion = useCallback(() => {
    if (!searchParams) return;
    setSearchParams({ ...searchParams, origin_region: undefined });
  }, [searchParams]);

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-5 pt-16 pb-20">
      <h1 className="text-4xl font-bold tracking-tight text-foreground">
        Treverra
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">Flights, in reverse.</p>

      <div className="mt-10 w-full max-w-md space-y-10">
        <SearchForm onSearch={handleSearch} />

        {searchParams ? (
          <SearchResults
            searchParams={searchParams}
            onClearRegion={handleClearRegion}
          />
        ) : (
          <p className="pt-8 text-center text-sm text-muted-foreground">
            Pick a destination to see the cheapest ways in.
          </p>
        )}
      </div>
    </div>
  );
};

export default Index;
