import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { DocumentRows } from "@/components/dashboard/docs/document-rows";
import { NoDocuments } from "@/components/dashboard/docs/no-documents";
import { ListPages } from "@/components/dashboard/list-pages";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import { listBrandDocuments } from "@zoonk/core/brands/documents/list-brand-documents";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/docs">;

async function readDocuments({ searchParams }: Pick<Props, "searchParams">) {
  const { page } = await searchParams;
  return readyOrMissing(await listBrandDocuments({ page: toPageNumber(page) }));
}

async function Documents({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { documents, page, pages, subscribed }, { person }] = await Promise.all([
    getExtracted(),
    readDocuments({ searchParams }),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const invite = !subscribed && (
    <SubscribeInvite isMain isOwner={person.role === "owner"} reason="docs" />
  );

  if (documents.length === 0 && page === 1) {
    return invite || <NoDocuments />;
  }

  return (
    <>
      {invite}
      <DocumentRows documents={documents} />
      <ListPages
        label={t("Documents")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/docs?page=${number}`}
      />
      {documents.some((document) => document.reading) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </>
  );
}

/** An empty list has its own way to add the first one. */
async function AddAction({ searchParams }: Pick<Props, "searchParams">) {
  const [t, { documents, subscribed }] = await Promise.all([
    getExtracted(),
    readDocuments({ searchParams }),
  ]);

  return subscribed && documents.length > 0 ? (
    <LearnLink className={buttonVariants({ variant: "outline" })} href="/dashboard/docs/new">
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "Adds a document to a company's docs.", message: "Add" })}
    </LearnLink>
  ) : null;
}

export default async function DocsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <AddAction searchParams={searchParams} />
        </Suspense>
      }
      title={t("Documents")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Documents searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
