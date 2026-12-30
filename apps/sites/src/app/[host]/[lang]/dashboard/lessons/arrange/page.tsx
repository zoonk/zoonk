import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { PageOrderEditor } from "@/components/dashboard/order/page-order-editor";
import { PageLanguages } from "@/components/dashboard/your-page/page-languages";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getPageOrder } from "@zoonk/core/brands/lessons/page-order";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons/arrange">;

async function Arrange({ searchParams }: Pick<Props, "searchParams">) {
  const { language: asked } = await searchParams;

  const { order, page } = await getPageOrder({ language: toSearchText(asked) }).then(
    readyOrMissing,
  );

  const { language, languages, pageId } = page;

  return (
    <>
      <PageLanguages
        current={language}
        pages={languages.map((code) => ({
          href: `/dashboard/lessons/arrange?language=${code}`,
          language: code,
        }))}
      />
      <PageOrderEditor key={language} language={language} pageId={pageId} saved={order} />
    </>
  );
}

/** Where each lesson stands on the page, the topics they're on, and what was taken off it. */
export default async function ArrangePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/lessons", label: t("Lessons") }}
      className="gap-10"
      measure="column"
      title={t("Order and topics")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Arrange searchParams={searchParams} />
      </Suspense>
    </DashboardChildPage>
  );
}
