import { NotFoundPage } from "@/components/errors/not-found-page";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { getCurrentGoal } from "@/lib/learn/current-goal";
import { listCurrentUserCompletedLessons } from "@zoonk/core/completed-lessons/list-current-user-completed-lessons";
import { listCurrentUserSavedLessons } from "@zoonk/core/saved-lessons/list-saved-lessons";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNoGoal } from "../_components/learn-no-goal";
import { LearnNotFound } from "../_components/learn-not-found";
import { SavedLessonsClient } from "./saved-lessons-client";

/** The same read as the completed lessons page, so its count is that page's and the link opens warm. */
const MAX_COMPLETED = 1000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Saved lessons") };
}

async function SavedLessonsBar() {
  const t = await getExtracted();

  return (
    <LearnPageBar back={{ href: "/today" }} listed="learner" root title={t("Saved lessons")} />
  );
}

async function SavedLessonsBody() {
  const goal = await getCurrentGoal();

  if (!goal) {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<SavedLessonsBar />}
        description={t("The lessons you save, ready to do again anytime.")}
        next="/saved-lessons"
        title={t("Saved lessons")}
      />
    );
  }

  const [result, completed] = await Promise.all([
    listCurrentUserSavedLessons({ goalId: goal.id }),
    listCurrentUserCompletedLessons({ goalId: goal.id, limit: MAX_COMPLETED, offset: 0 }),
  ]);

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  // A switch of goal on this page starts the list over: rows kept for one goal never show in another.
  return (
    <SavedLessonsClient
      completed={
        completed.status === "ready"
          ? { count: completed.lessons.length, latestTitle: completed.lessons[0]?.title ?? null }
          : { count: 0, latestTitle: null }
      }
      goalId={goal.id}
      key={goal.id}
      lessons={result.lessons}
    />
  );
}

async function SavedLessonsSkeleton() {
  const t = await getExtracted();

  return (
    <DetailSkeleton
      aside={false}
      bar={<SavedLessonsBar />}
      measure="list"
      title={t("Saved lessons")}
    />
  );
}

export default function SavedLessonsPage() {
  return (
    <Suspense fallback={<SavedLessonsSkeleton />}>
      <SavedLessonsBody />
    </Suspense>
  );
}
