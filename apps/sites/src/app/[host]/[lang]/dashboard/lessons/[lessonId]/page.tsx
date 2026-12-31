import { COURSE_PARAM, MISSING_PARAM } from "@/components/dashboard/courses/lesson-href";
import { DashboardBack } from "@/components/dashboard/dashboard-back";
import { AlsoIn } from "@/components/dashboard/lessons/also-in";
import { ChangedLesson } from "@/components/dashboard/lessons/changed-lesson";
import { LeftOut } from "@/components/dashboard/lessons/drafted/left-out";
import { LessonMaker } from "@/components/dashboard/lessons/lesson-maker";
import { LessonMenu } from "@/components/dashboard/lessons/lesson-menu";
import { toLessonPath } from "@/components/dashboard/lessons/lesson-path";
import { PublishedDrawer } from "@/components/dashboard/lessons/published-drawer";
import { PUBLISHED_PARAM } from "@/components/dashboard/lessons/published-param";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { listOpenLanguages } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { getLessonDraft } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { Page } from "@zoonk/learn/_components/page";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/lessons/[lessonId]">;

const NO_LANGUAGES: readonly string[] = [];

/** The languages change on their own, so the lesson never waits for them. */
async function MenuWithLanguages(menu: Omit<React.ComponentProps<typeof LessonMenu>, "languages">) {
  const languages = await listOpenLanguages({ lessonId: menu.lesson.id });
  return <LessonMenu {...menu} languages={languages} />;
}

async function Lesson({ params, searchParams }: Props) {
  const [{ lessonId }, query] = await Promise.all([params, searchParams]);

  const [t, locale, { lesson }, { company, person }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getLessonDraft({ id: lessonId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { canEdit, course, courses, draft } = lesson;
  const asked = courses.find(({ id }) => id === query[COURSE_PARAM]);
  const from = asked ?? (course?.isSeries ? course : null);
  const courseHref = from && (`/dashboard/courses/${from.id}` as const);

  // Made of something this editor has no place for, so the one that has opens it.
  if (!draft) {
    return redirect({ href: `/dashboard/courses/${course?.id ?? ""}/${lessonId}`, locale });
  }

  const menu = { address: company.address, lesson, placeId: course?.placeId ?? null };
  const path = toLessonPath(lesson);

  return (
    <ChangedLesson>
      <PageTopBar
        actions={
          canEdit && (
            <Suspense fallback={<LessonMenu {...menu} languages={NO_LANGUAGES} />}>
              <MenuWithLanguages {...menu} />
            </Suspense>
          )
        }
        back={
          <DashboardBack
            href={courseHref ?? "/dashboard/courses"}
            label={from?.title ?? t("Courses")}
          />
        }
      />
      <Page>
        <AlsoIn
          courses={courses.filter(({ id }) => id !== from?.id)}
          isAlone={from !== null && course !== null && !course.isSeries}
        />
        {!canEdit && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
        <LessonMaker
          courseHref={courseHref}
          lesson={{ ...lesson, draft }}
          opensAtMissing={query[MISSING_PARAM] !== undefined}
        />
        <Suspense>
          <LeftOut draftId={lesson.id} />
        </Suspense>
      </Page>
      {path && query[PUBLISHED_PARAM] && (
        <PublishedDrawer address={company.address} embed={lesson.embed} path={path} />
      )}
    </ChangedLesson>
  );
}

async function LessonSkeleton() {
  const t = await getExtracted();

  return (
    <>
      <PageTopBar back={<DashboardBack href="/dashboard/courses" label={t("Courses")} />} />
      <Page>
        <RowsSkeleton />
      </Page>
    </>
  );
}

export default function LessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
