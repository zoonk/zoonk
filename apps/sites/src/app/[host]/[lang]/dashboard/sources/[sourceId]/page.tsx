import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { DocumentActions } from "@/components/dashboard/sources/document-actions";
import { DocumentFacts } from "@/components/dashboard/sources/document-facts";
import { DocumentPages } from "@/components/dashboard/sources/document-pages";
import { DocumentProblem } from "@/components/dashboard/sources/document-problem";
import { FoundProducts } from "@/components/dashboard/sources/found-products";
import { ProveWebsite } from "@/components/dashboard/sources/prove-website";
import { WebsitePanel } from "@/components/dashboard/sources/website-panel";
import { WebsiteProducts } from "@/components/dashboard/sources/website-products";
import { readyOrMissing, toPageNumber } from "@/lib/dashboard-answer";
import {
  type DocumentSummary,
  getBrandDocument,
} from "@zoonk/core/brands/documents/list-brand-documents";
import { type BrandDashboard, getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { SoftBreaks } from "@zoonk/ui/components/soft-breaks";
import { Spinner } from "@zoonk/ui/components/spinner";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/sources/[sourceId]">;
type Read = Extract<Awaited<ReturnType<typeof getBrandDocument>>, { status: "ready" }>;

async function BackToSources({
  children,
  title,
  ...page
}: Omit<React.ComponentProps<typeof DashboardChildPage>, "back">) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/sources", label: t({ id: "companySources", message: "Sources" }) }}
      title={title}
      {...page}
    >
      {children}
    </DashboardChildPage>
  );
}

function SourceName({ document }: { document: DocumentSummary }) {
  return (
    <span className="wrap-anywhere hyphens-none">
      <SoftBreaks breaksHost>{document.title}</SoftBreaks>
    </span>
  );
}

/** A website just added, for the few seconds until its products are known. */
async function FirstReading({ document }: { document: DocumentSummary }) {
  const t = await getExtracted();

  return (
    <BackToSources title={<SourceName document={document} />}>
      <WebsitePanel
        mark={
          <Spinner
            aria-label={t({
              description: "[being-read] Our AI is reading the document or jobs page.",
              id: "beingRead",
              message: "Reading",
            })}
            className="size-8"
          />
        }
      />
      <RefreshUntilReady again={t("Check again")} />
    </BackToSources>
  );
}

async function Found({
  company,
  document,
  findings,
}: Pick<BrandDashboard, "company"> & {
  document: DocumentSummary;
  findings: NonNullable<Read["findings"]>;
}) {
  const t = await getExtracted();

  return (
    <BackToSources
      title={
        <span className="wrap-anywhere hyphens-none">
          {t({
            description:
              "Title over the products we found on a company's other website, which its page doesn't have yet. {website} is an address such as shop.acme.com.",
            message: "New on {website}",
            values: { website: document.title },
          })}
        </span>
      }
    >
      <FoundProducts
        company={company}
        document={document}
        findings={findings}
        key={findings.revision}
      />
    </BackToSources>
  );
}

/** What it brought to the page, or how to show it's the company's. */
async function WebsiteState({
  canProve,
  document: { domain, id, problem, products, readAt, reading, website },
}: {
  canProve: boolean;
  document: DocumentSummary;
}) {
  const t = await getExtracted();

  if (website?.isOwn) {
    return products.length > 0 || !(problem || reading) ? (
      <WebsiteProducts isUnread={readAt === null && !website.isMain} products={products} />
    ) : null;
  }

  return canProve && website && domain ? (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "[your-website] It is a website the company added: show that it belongs to you.",
          id: "showWebsiteIsYours",
          message: "Show it’s yours",
        })}
      </PageSectionTitle>
      <ProveWebsite documentId={id} domain={domain} isHosted={website.isHosted} />
    </PageSection>
  ) : null;
}

async function Source({ params, searchParams }: Props) {
  const [{ sourceId }, query, t, { company, person }] = await Promise.all([
    params,
    searchParams,
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { document, findings, lessons, page, pages, rows, subscribed } = readyOrMissing(
    await getBrandDocument({ documentId: sourceId, page: toPageNumber(query.page) }),
  );

  const { website } = document;

  if (website?.isOwn && document.reading && document.readAt === null) {
    return <FirstReading document={document} />;
  }

  if (website && findings) {
    return <Found company={company} document={document} findings={findings} />;
  }

  return (
    <BackToSources
      actions={(subscribed || website) && <DocumentActions document={document} lessons={lessons} />}
      measure="column"
      title={<SourceName document={document} />}
    >
      {document.problem && !document.reading && (
        <DocumentProblem canEdit={subscribed} document={document} problem={document.problem} />
      )}
      {website && <WebsiteState canProve={person.role !== "member"} document={document} />}
      <DocumentFacts document={document} lessons={lessons} />
      {document.origin !== "upload" && rows.length > 0 && <DocumentPages rows={rows} />}
      <ListPages
        label={t("Pages")}
        page={page}
        pages={pages}
        toHref={(number) => `/dashboard/sources/${document.id}?page=${number}`}
      />
      {document.reading && <RefreshUntilReady again={t("Check again")} />}
    </BackToSources>
  );
}

export default function SourcePage(props: Props) {
  return (
    <Suspense
      fallback={
        <BackToSources measure="column" title={<PendingTitle />}>
          <RowsSkeleton />
        </BackToSources>
      }
    >
      <Source {...props} />
    </Suspense>
  );
}
