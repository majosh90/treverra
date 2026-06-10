import { Link, useParams } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { MarkdownRenderer } from "@/components/markdown/MarkdownRenderer";
import { FlightCTA } from "@/components/markdown/FlightCTA";
import { BlogPostSkeleton } from "@/components/blog/BlogPostSkeleton";
import { BlogPostNotFound } from "@/components/blog/BlogPostNotFound";
import { BlogSEO } from "@/components/blog/BlogSEO";
import { EmailCaptureForm } from "@/components/blog/EmailCaptureForm";
import { useBlogPost } from "@/hooks/useBlogPost";
import {
  derivePrimaryDestination,
  formatPrimaryDestination,
} from "@/lib/posts/derivePrimaryDestination";

export default function BlogPost() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, error, refetch } = useBlogPost(slug);

  if (isLoading) {
    return (
      <PublicLayout>
        <BlogPostSkeleton />
      </PublicLayout>
    );
  }

  if (error) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Couldn't load post</AlertTitle>
            <AlertDescription className="flex items-center justify-between gap-4">
              <span>Something went wrong.</span>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      </PublicLayout>
    );
  }

  if (!data) {
    return (
      <PublicLayout>
        <BlogPostNotFound />
      </PublicLayout>
    );
  }

  const primary = derivePrimaryDestination(data.post_destinations);
  const publishedDate = (() => {
    const d = parseISO(data.published_at);
    return Number.isNaN(d.getTime()) ? "" : format(d, "MMMM d, yyyy");
  })();

  return (
    <PublicLayout>
      <BlogSEO post={data} />

      {data.hero_image_url && (
        <div className="w-full bg-muted">
          <img
            src={data.hero_image_url}
            alt={data.hero_image_alt ?? ""}
            className="mx-auto max-h-96 w-full object-cover"
          />
        </div>
      )}

      <article className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <header className="mb-8">
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
            {data.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            {publishedDate && <time dateTime={data.published_at}>{publishedDate}</time>}
            {primary && (
              <>
                <span aria-hidden>·</span>
                <Badge variant="secondary" className="font-normal">
                  {formatPrimaryDestination(primary)}
                </Badge>
              </>
            )}
          </div>
        </header>

        <MarkdownRenderer
          source={data.body_markdown}
          components={{
            flightcta: ((props: { to?: string; label?: string }) => (
              <FlightCTA {...props} to={props.to ?? primary?.iata ?? undefined} />
            )) as never,
          } as never}
        />

        {data.faqs.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-semibold">Frequently asked questions</h2>
            <Accordion type="single" collapsible className="mt-4">
              {data.faqs.map((faq, i) => (
                <AccordionItem key={i} value={`faq-${i}`}>
                  <AccordionTrigger className="min-h-11 text-left">
                    {faq.question}
                  </AccordionTrigger>
                  <AccordionContent className="text-base text-muted-foreground">
                    {faq.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        )}

        <section className="mt-12 border-t border-border pt-8">
          <FlightCTA
            to={primary?.iata ?? undefined}
            label={
              primary?.city
                ? `Find flights to ${primary.city}`
                : primary?.iata
                  ? `Find flights to ${primary.iata}`
                  : undefined
            }
          />
        </section>

        <section className="mt-12 border-t border-border pt-8">
          <EmailCaptureForm sourcePostSlug={data.slug} />
        </section>

        <footer className="mt-8 border-t border-border pt-6">
          <Button asChild variant="ghost" className="min-h-11">
            <Link to="/blog">
              <ArrowLeft className="h-4 w-4" />
              Back to blog
            </Link>
          </Button>
        </footer>

      </article>
    </PublicLayout>
  );
}
