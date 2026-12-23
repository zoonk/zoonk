import { DocumentActions } from "@/components/dashboard/docs/document-actions";
import { DocumentFacts } from "@/components/dashboard/docs/document-facts";
import { DocumentPages } from "@/components/dashboard/docs/document-pages";
import { DocumentProblem } from "@/components/dashboard/docs/document-problem";
import { getBrandDocument } from "@zoonk/core/brands/documents/list-brand-documents";
import { DashboardChildPage, PendingTitle } from "@zoonk/dashboard/page/child-page";
import { readyOrMissing, toPageNumber } from "@zoonk/dashboard/page/dashboard-answer";
import { ListPages } from "@zoonk/dashboard/page/list-pages";
import { RowsSkeleton } from "@zoonk/dashboard/page/rows-skeleton";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { SoftBreaks } from "@zoonk/ui/components/soft-breaks";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/docs/[documentId]">;

async function Document({ params, searchParams }: Props) {
  const [{ documentId }, query, t] = await Promise.all([params, searchParams, getExtracted()]);

  const { document, lessons, page, pages, rows, subscribed } = readyOrMissing(
    await getBrandDocument({ documentId, page: toPageNumber(query.page) }),
  );

  return (
    <DashboardChildPage
      actions={subscribed && <DocumentActions document={document} lessons={lessons} />}
      back={{ href: "/dashboard/docs", label: t("Documents") }}
      measure="column"
      title={
        <span className="wrap-anywhere hyphens-none">
          <SoftBreaks breaksHost>{document.title}</SoftBreaks>
        </span>
      }
    >
      {document.problem && !document.reading && (
        <DocumentProblem canEdit={subscribed} document={document} problem={document.problem} />
      )}
      <DocumentFacts document={document} lessons={lessons} />
      {document.origin !== "upload" && rows.length > 0 && <DocumentPages rows={rows} />}
      <ListPages
        label={t("Pages")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/docs/${document.id}?page=${number}`}
      />
      {document.reading && <RefreshUntilReady again={t("Check again")} />}
    </DashboardChildPage>
  );
}

async function DocumentSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/docs", label: t("Documents") }}
      measure="column"
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function DocumentPage(props: Props) {
  return (
    <Suspense fallback={<DocumentSkeleton />}>
      <Document {...props} />
    </Suspense>
  );
}
