import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { listGoalMindMaps } from "@zoonk/core/mind-maps/list-goal-mind-maps";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  buildStudyHref,
  readMindMapPlace,
  readMindMapTab,
} from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { buildMindMapDeck, findDeckStart } from "@zoonk/player/mind-maps/mind-map-deck";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { MainLearnProvider } from "../components/learn/main-learn-provider";
import { TaskNotFound } from "../components/learn/task-not-found";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { readOpeningLessons } from "../lib/mind-maps/read-opening-lessons";
import { MindMapStudyClient } from "./study-client";
import { StudySkeleton } from "./study-skeleton";

export async function getMindMapStudyMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Mind maps") };
}

type Props = RouteProps;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

async function StudyBody({ searchParams }: Pick<Props, "searchParams">) {
  const [language, session, goal, query] = await Promise.all([
    lang(),
    getLearnerSession(),
    getCurrentGoal(),
    searchParams,
  ]);

  const view = readMindMapTab(first(query.view)) ?? "chapters";
  const place = readMindMapPlace(query);

  if (!session) {
    return <AuthGateScreen next={buildStudyHref({ place, study: "/mind-maps/study", view })} />;
  }

  if (!goal) {
    redirect({ href: "/start", locale: language });
    return null;
  }

  const result = await listGoalMindMaps({ goalId: goal.id });

  if (result.status !== "ready") {
    return <TaskNotFound />;
  }

  const deck = buildMindMapDeck({ mindMaps: result.mindMaps, view });
  const start = findDeckStart({ deck, place });
  const lessons = await readOpeningLessons({ deck, goalId: goal.id, start });

  return (
    <MindMapStudyClient
      deck={deck}
      goalId={goal.id}
      lessons={lessons}
      saved={result.mindMaps.saved.map(({ kind, targetId }) => ({ kind, targetId }))}
      start={start}
      view={view}
    />
  );
}

export function MindMapStudyPage({ searchParams }: Props) {
  return (
    <MainLearnProvider>
      <Suspense fallback={<StudySkeleton />}>
        <StudyBody searchParams={searchParams} />
      </Suspense>
    </MainLearnProvider>
  );
}
