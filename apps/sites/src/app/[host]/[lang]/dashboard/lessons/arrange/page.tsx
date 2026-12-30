import { PageCourses } from "@/components/dashboard/courses/page-courses";
import { DashboardChildPage } from "@/components/dashboard/dashboard-page";
import { PageLanguages } from "@/components/dashboard/your-page/page-languages";
import { readyOrMissing, toSearchText } from "@/lib/dashboard-answer";
import { getBrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons/arrange">;

async function Arrange({ searchParams }: Pick<Props, "searchParams">) {
  const { language: asked } = await searchParams;

  const academy = await getBrandAcademy({ language: toSearchText(asked) }).then(readyOrMissing);

  const { color, hidden, howTo, ideas, language, languages, loose, pageId, topics, waiting } =
    academy;

  return (
    <>
      <PageLanguages
        current={language}
        pages={languages.map((code) => ({
          href: `/dashboard/lessons/arrange?language=${code}`,
          language: code,
        }))}
      />
      <PageCourses
        color={color}
        key={language}
        language={language}
        saved={{ hidden, howTo, ideas, loose, pageId, topics }}
        waiting={waiting}
      />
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
