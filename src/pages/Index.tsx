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
    <div className="flex min-h-screen flex-col items-center bg-background px-4 pt-12 pb-16">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Treverra</h1>
      <p className="mt-1 text-sm text-muted-foreground">Flights, in reverse.</p>

      <div className="mt-8 w-full max-w-md space-y-8">
        <SearchForm onSearch={handleSearch} />
        <SearchResults
          searchParams={searchParams}
          onClearRegion={handleClearRegion}
        />
      </div>
    </div>
  );
};

export default Index;
