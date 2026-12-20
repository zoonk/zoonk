import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { Button } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { type Metadata } from "next";
import { Suspense } from "react";
import { buildNewsletterHref, parseNewsletterFilters } from "./_utils/newsletter-list-params";
import { NewsletterFilters, NewsletterFiltersSkeleton } from "./newsletter-filters";
import { NewsletterList, NewsletterListSkeleton } from "./newsletter-list";

export const metadata: Metadata = { title: "Newsletter" };

type Params = Pick<PageProps<"/newsletter">, "searchParams">;

/** Disabled until the filters resolve, so the file is never one the list isn't showing. */
function ExportButton({ href }: { href?: string }) {
  const icon = <DownloadIcon aria-hidden="true" />;

  if (!href) {
    return (
      <Button disabled icon={icon} size="bar" variant="outline">
        Export CSV
      </Button>
    );
  }

  return (
    <Button icon={icon} render={<a href={href} />} size="bar" variant="outline">
      Export CSV
    </Button>
  );
}

/** The file holds what the list shows: the same search and filters, every page. */
async function ExportAction({ searchParams }: Params) {
  const filters = parseNewsletterFilters(await searchParams);
  return <ExportButton href={buildNewsletterHref("/newsletter/export", filters)} />;
}

export default function NewsletterPage({ searchParams }: PageProps<"/newsletter">) {
  return (
    <AdminPage>
      <AdminPageHeader
        actions={
          <Suspense fallback={<ExportButton />}>
            <ExportAction searchParams={searchParams} />
          </Suspense>
        }
        title="Newsletter"
      />

      <AdminPageBody>
        <Suspense fallback={<NewsletterFiltersSkeleton />}>
          <NewsletterFilters searchParams={searchParams} />
        </Suspense>

        <Suspense fallback={<NewsletterListSkeleton />}>
          <NewsletterList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
