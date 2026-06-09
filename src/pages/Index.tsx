import { useState, useCallback } from "react";
import { Helmet } from "react-helmet-async";
import { SearchForm, type SearchParams } from "@/components/SearchForm";
import { SearchResults } from "@/components/SearchResults";
import { GatewayResults } from "@/components/GatewayResults";
import { isGatewaySearchEnabled } from "@/lib/featureFlags";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { FromTheTrove } from "@/components/home/FromTheTrove";
import { HowItWorks } from "@/components/home/HowItWorks";
import { LatestGuides } from "@/components/home/LatestGuides";
import { SITE_NAME, SITE_URL } from "@/lib/seo/constants";

const HOME_TITLE = `${SITE_NAME} — Every great trip has side quests.`;
const HOME_DESCRIPTION =
  "Destination-first flight search. Find the cheapest gateway cities to fly into, then build the trip from there — day trips, rail hops, side quests.";

const Index = () => {
  const [searchParams, setSearchParams] = useState<SearchParams | null>(null);

  const handleSearch = useCallback((params: SearchParams) => {
    setSearchParams(params);
  }, []);

  const handleClearRegion = useCallback(() => {
    if (!searchParams) return;
    setSearchParams({ ...searchParams, origin_region: undefined });
  }, [searchParams]);

  const isSearching = searchParams !== null;

  return (
    <PublicLayout>
      <Helmet>
        <title>{HOME_TITLE}</title>
        <meta name="description" content={HOME_DESCRIPTION} />
        <link rel="canonical" href={`${SITE_URL}/`} />
        <meta property="og:title" content={HOME_TITLE} />
        <meta property="og:description" content={HOME_DESCRIPTION} />
        <meta property="og:url" content={`${SITE_URL}/`} />
        <meta property="og:type" content="website" />
      </Helmet>

      <div className="flex flex-col items-center px-5 pb-4 pt-10 text-center md:pt-16">
        <h1 className="max-w-2xl text-3xl font-medium leading-tight text-foreground md:text-4xl">
          Every great trip has side quests.
        </h1>
        <p className="mt-3 text-lg text-muted-foreground md:text-xl">
          A trove of unexpected destinations.
        </p>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          Tell us where you're going — we'll surface the cheapest gateway
          cities, and the side trips worth taking from there.
        </p>
      </div>

      <div className="mx-auto w-full max-w-md px-5">
        <SearchForm onSearch={handleSearch} />
        {isSearching && (
          <div className="mt-10">
            {isGatewaySearchEnabled() ? (
              <GatewayResults searchParams={searchParams!} />
            ) : (
              <SearchResults
                searchParams={searchParams}
                onClearRegion={handleClearRegion}
              />
            )}
          </div>
        )}
      </div>

      {!isSearching && (
        <div className="mt-14 flex flex-col gap-14 pb-8 md:mt-20 md:gap-20">
          <FromTheTrove />
          <HowItWorks />
          <LatestGuides />
        </div>
      )}
    </PublicLayout>
  );
};

export default Index;
