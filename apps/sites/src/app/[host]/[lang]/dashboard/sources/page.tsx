import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { DocumentRows } from "@/components/dashboard/sources/document-rows";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listBrandDocuments } from "@zoonk/core/brands/documents/list-brand-documents";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/sources">;

async function readDocuments({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;
  return readyOrMissing(await listBrandDocuments({ page: toPageNumber(page) }));
}

async function Sources({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { documents, page, pages }, { company }] = await Promise.all([
    getExtracted(),
    readDocuments({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <>
      <DocumentRows company={company} documents={documents} />
      <ListPages
        label={t({ id: "companySources", message: "Sources" })}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/sources?page=${number}`}
      />
      {documents.some((document) => document.reading) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </>
  );
}

export default async function SourcesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <LearnLink className={buttonVariants({ variant: "outline" })} href="/dashboard/sources/new">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "Adds a website or a file to a company's sources.", message: "Add" })}
        </LearnLink>
      }
      title={t({ id: "companySources", message: "Sources" })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Sources searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
