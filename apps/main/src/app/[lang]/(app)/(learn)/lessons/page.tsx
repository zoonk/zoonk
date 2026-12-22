import { listCurrentUserCompletedLessons } from "@zoonk/core/completed-lessons/list-current-user-completed-lessons";
import { COMPLETED_LESSON_PAGE_SIZE } from "@zoonk/core/completed-lessons/page-size";
import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { listCurrentUserSavedLessons } from "@zoonk/core/saved-lessons/list-saved-lessons";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { AuthGatePage } from "@zoonk/learner-web/components/auth-gate";
import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { encodeCursor } from "@zoonk/utils/offset-cursor";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LessonsClient } from "./lessons-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your lessons") };
}

async function LessonsBar({ listed = false }: { listed?: boolean }) {
  const t = await getExtracted();

  return (
    <LearnPageBar
      back={{ href: "/today" }}
      listed={listed ? "learner" : undefined}
      root
      title={t("Your lessons")}
    />
  );
}

async function LessonsBody() {
  const goal = await getCurrentGoal();

  const [completed, saved] = await Promise.all([
    listCurrentUserCompletedLessons({
      goalId: goal?.id,
      limit: COMPLETED_LESSON_PAGE_SIZE,
      offset: 0,
    }),
    goal ? listCurrentUserSavedLessons({ goalId: goal.id }) : null,
  ]);

  if (completed.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <>
        <LessonsBar />
        <AuthGatePage
          description={t("The lessons you finish and save, ready to do again anytime.")}
          next="/lessons"
          title={t("Your lessons")}
        />
      </>
    );
  }

  if (completed.status !== "ready" || (saved && saved.status !== "ready")) {
    return <LearnNotFound />;
  }

  // A switch of goal on this page starts it over: saves kept for one goal never show in another.
  return (
    <LessonsClient
      first={{
        filter: completed.filter,
        lessons: completed.lessons,
        nextCursor: completed.hasMore ? encodeCursor(completed.lessons.length) : null,
      }}
      goalId={goal?.id}
      key={goal?.id}
      saved={saved?.lessons ?? []}
    />
  );
}

async function LessonsSkeleton() {
  const t = await getExtracted();

  return (
    <DetailSkeleton
      aside={false}
      bar={<LessonsBar listed />}
      measure="list"
      title={t("Your lessons")}
    />
  );
}

export default function LessonsPage() {
  return (
    <Suspense fallback={<LessonsSkeleton />}>
      <LessonsBody />
    </Suspense>
  );
}
