import { SearchForm, type SearchParams } from "@/components/SearchForm";

const Index = () => {
  const handleSearch = (params: SearchParams) => {
    console.log("Search submitted:", params);
  };

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 pt-12 pb-16">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Treverra</h1>
      <p className="mt-1 text-sm text-muted-foreground">Flights, in reverse.</p>

      <div className="mt-8 w-full max-w-md">
        <SearchForm onSearch={handleSearch} />
      </div>
    </div>
  );
};

export default Index;
