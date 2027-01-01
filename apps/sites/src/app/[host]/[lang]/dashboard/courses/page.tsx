import { TeamCourses } from "@/components/dashboard/courses/team-courses";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { OpenDraftAsks } from "@/components/dashboard/lessons/drafted/open-draft-asks";
import { CourseRow, LessonLegend, LessonRow } from "@/components/dashboard/lessons/lesson-row";
import { NoLessons } from "@/components/dashboard/lessons/no-lessons";
import { PageMenu } from "@/components/dashboard/lessons/page-menu";
import { PeopleAsked } from "@/components/dashboard/lessons/people-asked";
import { ListPages } from "@/components/dashboard/list-pages";
import { PageLanguages } from "@/components/dashboard/your-page/page-languages";
import { readyOrMissing, toPageNumber, toSearchText } from "@/lib/dashboard-answer";
import { listTeamCourses } from "@zoonk/core/brands/courses/list-team-courses";
import { listOpenDraftAsks } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { listPageLessons } from "@zoonk/core/brands/lesson-drafts/list-page-lessons";
import { listBrandProblems } from "@zoonk/core/brands/problems/list-brand-problems";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses">;

const ASKED_SHOWN = 5;

/** It changes on its own, so the list never waits for it. */
async function DraftsInProgress() {
  const { asks } = await listOpenDraftAsks().then(readyOrMissing);
  return <OpenDraftAsks asks={asks} />;
}

async function Lessons({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;

  const [t, { courses, drafts, lessons, page }, { problems }, team] = await Promise.all([
    getExtracted(),
    listPageLessons({ language: toSearchText(query.language) }).then(readyOrMissing),
    listBrandProblems({ waiting: true }).then(readyOrMissing),
    listTeamCourses({ page: toPageNumber(query.page) }).then(readyOrMissing),
  ]);

  const rows = [...lessons, ...drafts];
  const isCounted = lessons.some(({ counts }) => counts !== null && counts.opened > 0);

  return (
    <>
      <PageLanguages
        current={page.language}
        pages={page.languages.map((code) => ({
          href: `/dashboard/courses?language=${code}`,
          language: code,
        }))}
      />
      {courses.length > 0 && (
        <ListGroup>
          {courses.map((row) => (
            <CourseRow key={row.id} row={row} />
          ))}
        </ListGroup>
      )}
      {rows.length === 0 && courses.length === 0 && <NoLessons />}
      {rows.length > 0 && (
        <div className="flex flex-col gap-3">
          {isCounted && (
            <LessonLegend showsEmbedded={lessons.some(({ counts }) => counts?.embedded.opened)} />
          )}
          <ListGroup>
            {rows.map((row) => (
              <LessonRow key={row.id} row={row} />
            ))}
          </ListGroup>
        </div>
      )}
      <Suspense fallback={null}>
        <DraftsInProgress />
      </Suspense>
      <PeopleAsked problems={problems.slice(0, ASKED_SHOWN)} />
      <TeamCourses courses={team.courses} />
      <ListPages
        label={t("Pages of courses")}
        page={team.page}
        pages={team.pages}
        toHref={(number) => `/dashboard/courses?language=${page.language}&page=${number}`}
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
      title={t("Courses")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Lessons searchParams={searchParams} />
      </Suspense>
      <BottomBar>
        <BottomBarActions>
          <EnterLink href="/dashboard/lessons/new">
            {t({
              description: "The button that starts a new lesson or course for a company's page.",
              message: "New",
            })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </DashboardRootPage>
  );
}
