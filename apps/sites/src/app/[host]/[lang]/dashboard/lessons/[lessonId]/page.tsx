import { DashboardBack } from "@/components/dashboard/dashboard-back";
import { LessonMaker } from "@/components/dashboard/lessons/lesson-maker";
import { LessonMenu } from "@/components/dashboard/lessons/lesson-menu";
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

async function Lesson({ params, searchParams }: Props) {
  const [{ lessonId }, query] = await Promise.all([params, searchParams]);

  const [t, locale, { lesson }, { company, person }] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getLessonDraft({ id: lessonId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  const { canEdit, course, draft } = lesson;
  const languages = course && canEdit ? await listOpenLanguages({ lessonId: lesson.id }) : [];

  // Made of something this editor has no place for, so the one that has opens it.
  if (!draft) {
    return redirect({ href: `/dashboard/courses/${course?.id ?? ""}/${lessonId}`, locale });
  }

  return (
    <>
      <PageTopBar
        actions={
          canEdit && (
            <LessonMenu languages={languages} lesson={lesson} placeId={course?.placeId ?? null} />
          )
        }
        back={<DashboardBack href="/dashboard/lessons" label={t("Lessons")} />}
      />
      <Page>
        {!canEdit && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
        <LessonMaker lesson={{ ...lesson, draft }} />
      </Page>
      {course && query[PUBLISHED_PARAM] && (
        <PublishedDrawer address={company.address} slug={course.slug} />
      )}
    </>
  );
}

async function LessonSkeleton() {
  const t = await getExtracted();

  return (
    <>
      <PageTopBar back={<DashboardBack href="/dashboard/lessons" label={t("Lessons")} />} />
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
