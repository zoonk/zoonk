import { AuthGatePage } from "@/components/auth-gate";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { getCurrentGoal } from "@/lib/learn/current-goal";
import { listCurrentUserCompletedLessons } from "@zoonk/core/completed-lessons/list-current-user-completed-lessons";
import { listCurrentUserSavedLessons } from "@zoonk/core/saved-lessons/list-saved-lessons";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNotFound } from "../_components/learn-not-found";
import { LessonsClient } from "./lessons-client";

/** The page holds the whole list, so switching tabs, narrowing it and showing more load nothing. */
const MAX_LISTED = 1000;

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
    listCurrentUserCompletedLessons({ goalId: goal?.id, limit: MAX_LISTED, offset: 0 }),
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
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  // A switch of goal on this page starts it over: saves kept for one goal never show in another.
  return (
    <LessonsClient
      completed={completed.lessons}
      filter={completed.filter}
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
