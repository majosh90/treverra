import { useState, useCallback } from "react";
import { SearchForm, type SearchParams } from "@/components/SearchForm";
import { SearchResults } from "@/components/SearchResults";
import { TreverraBrandmark } from "@/components/brand/TreverraBrandmark";
import { TreverraWordmark } from "@/components/brand/TreverraWordmark";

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
    <div className="flex min-h-screen flex-col items-center bg-background px-5 pb-20">
      <header className="flex w-full flex-col items-center pt-8 md:pt-12">
        <TreverraLockup variant="light" className="h-12 md:h-16 w-auto" />
      </header>

      <div className="mt-4 md:mt-5 flex flex-col items-center text-center">
        <h1 className="text-xl md:text-2xl font-normal text-foreground">
          Flights, in reverse.
        </h1>
        <p className="mt-2 text-base md:text-lg text-muted-foreground">
          A trove of unexpected ways in.
        </p>
      </div>

      <div className="mt-10 md:mt-12 w-full max-w-md space-y-10">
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
