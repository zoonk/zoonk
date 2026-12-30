import { OtherCourses } from "@/components/dashboard/courses/other-courses";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { WaitingRecordings } from "@/components/dashboard/lessons/drafted/waiting-recordings";
import { LessonLegend, LessonRow } from "@/components/dashboard/lessons/lesson-row";
import { NoLessons } from "@/components/dashboard/lessons/no-lessons";
import { PageMenu } from "@/components/dashboard/lessons/page-menu";
import { PeopleAsked } from "@/components/dashboard/lessons/people-asked";
import { ListPages } from "@/components/dashboard/list-pages";
import { PageLanguages } from "@/components/dashboard/your-page/page-languages";
import { readyOrMissing, toPageNumber, toSearchText } from "@/lib/dashboard-answer";
import { listBrandCourses } from "@zoonk/core/brands/courses/list-brand-courses";
import { listOpenDraftAsks } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { listPageLessons } from "@zoonk/core/brands/lesson-drafts/list-page-lessons";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons">;

const ASKED_SHOWN = 5;

async function Lessons({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;

  const [t, { drafts, lessons, page }, { waiting }, others, { asks }] = await Promise.all([
    getExtracted(),
    listPageLessons({ language: toSearchText(query.language) }).then(readyOrMissing),
    listBrandProblems().then(readyOrMissing),
    listBrandCourses({ page: toPageNumber(query.page) }).then(readyOrMissing),
    listOpenDraftAsks().then(readyOrMissing),
  ]);

  const rows = [...lessons, ...drafts];
  const isCounted = lessons.some(({ counts }) => counts !== null && counts.opened > 0);

  return (
    <>
      <PageLanguages
        current={page.language}
        pages={page.languages.map((code) => ({
          href: `/dashboard/lessons?language=${code}`,
          language: code,
        }))}
      />
      <WaitingRecordings asks={asks} />
      {rows.length === 0 ? (
        <NoLessons />
      ) : (
        <div className="flex flex-col gap-3">
          {isCounted && <LessonLegend />}
          <ListGroup>
            {rows.map((row) => (
              <LessonRow key={row.id} row={row} />
            ))}
          </ListGroup>
        </div>
      )}
      <PeopleAsked problems={waiting.problems.slice(0, ASKED_SHOWN)} />
      <OtherCourses courses={others.courses} />
      <ListPages
        label={t("Pages of courses")}
        page={others.page}
        pages={others.pages}
        toHref={(number) => `/dashboard/lessons?language=${page.language}&page=${number}`}
      />
    </>
  );
}

export default async function LessonsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <PageMenu />
        </Suspense>
      }
      className="gap-10"
      measure="column"
      title={t("Lessons")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Lessons searchParams={searchParams} />
      </Suspense>
      <BottomBar>
        <BottomBarActions>
          <EnterLink href="/dashboard/lessons/new">{t("New lesson")}</EnterLink>
        </BottomBarActions>
      </BottomBar>
    </DashboardRootPage>
  );
}
