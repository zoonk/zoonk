import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { LessonEditor } from "@/components/dashboard/lesson-editor/lesson-editor";
import { RowsSkeleton } from "@/components/dashboard/rows-skeleton";
import { SubscribeInvite } from "@/components/dashboard/subscribe-invite";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandLesson } from "@zoonk/core/brands/courses/get-brand-lesson";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses/[courseId]/[lessonId]">;

async function Lesson({ params }: Props) {
  const { courseId, lessonId } = await params;

  const [t, { lesson, subscribed }, { person }] = await Promise.all([
    getExtracted(),
    getBrandLesson({ lessonId }).then(readyOrMissing),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return (
    <DashboardChildPage
      actions={
        <a
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={`/learn/${lesson.id}`}
          rel="noopener"
          target="_blank"
        >
          {t("Try it")}
          <ExternalLinkIcon aria-hidden="true" data-icon="inline-end" />
        </a>
      }
      back={{ href: `/dashboard/courses/${courseId}`, label: lesson.course?.title ?? t("Courses") }}
      title={lesson.title}
    >
      {!subscribed && <SubscribeInvite isOwner={person.role === "owner"} reason="edit" />}
      <LessonEditor canEdit={subscribed} lesson={lesson} />
    </DashboardChildPage>
  );
}

async function LessonSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/courses", label: t("Courses") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function LessonPage(props: Props) {
  return (
    <Suspense fallback={<LessonSkeleton />}>
      <Lesson {...props} />
    </Suspense>
  );
}
