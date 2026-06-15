import { useState, useCallback, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { Bookmark, BookmarkCheck, Loader2 } from "lucide-react";
import { SearchForm, type SearchParams } from "@/components/SearchForm";
import { SearchResults } from "@/components/SearchResults";
import { GatewayResults } from "@/components/GatewayResults";
import { isGatewaySearchEnabled, isAccountsEnabled } from "@/lib/featureFlags";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { FromTheTrove } from "@/components/home/FromTheTrove";
import { HowItWorks } from "@/components/home/HowItWorks";
import { LatestGuides } from "@/components/home/LatestGuides";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { logSearchEvent } from "@/lib/analytics";
import { paramsToSavedSearch, saveSearchForUser, addAnonSavedSearch } from "@/lib/accounts/savedSearches";
import { SITE_NAME, SITE_URL } from "@/lib/seo/constants";

const HOME_TITLE = `${SITE_NAME} — Every great trip has side quests.`;
const HOME_DESCRIPTION =
  "Destination-first flight search. Find the cheapest gateway cities to fly into, then build the trip from there — day trips, rail hops, side quests.";

const Index = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useState<SearchParams | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  const handleSearch = useCallback(
    (params: SearchParams) => {
      setSearchParams(params);
      logSearchEvent(params, user?.id ?? null);
    },
    [user],
  );

  // Reset the save button whenever a new search runs.
  useEffect(() => {
    setSaveState("idle");
  }, [searchParams]);

  const handleClearRegion = useCallback(() => {
    if (!searchParams) return;
    setSearchParams({ ...searchParams, origin_region: undefined });
  }, [searchParams]);

  const handleSaveSearch = useCallback(async () => {
    if (!searchParams) return;
    setSaveState("saving");
    const input = paramsToSavedSearch(searchParams);
    if (user) {
      const { error } = await saveSearchForUser(user.id, input);
      if (error) {
        setSaveState("idle");
        toast({ variant: "destructive", title: "Couldn't save", description: error.message });
        return;
      }
      toast({ title: "Search saved", description: "Find it anytime in your account." });
    } else {
      addAnonSavedSearch(input);
      toast({ title: "Search saved", description: "Sign in to keep it across your devices." });
    }
    setSaveState("saved");
  }, [searchParams, user, toast]);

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
          <>
            {isAccountsEnabled() && (
            <div className="mt-4 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void handleSaveSearch()}
                disabled={saveState !== "idle"}
              >
                {saveState === "saving" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : saveState === "saved" ? (
                  <BookmarkCheck className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                {saveState === "saved" ? "Saved" : "Save this search"}
              </Button>
            </div>
            )}
            <div className="mt-6">
              {isGatewaySearchEnabled() ? (
                <GatewayResults searchParams={searchParams!} />
              ) : (
                <SearchResults searchParams={searchParams} onClearRegion={handleClearRegion} />
              )}
            </div>
          </>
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
