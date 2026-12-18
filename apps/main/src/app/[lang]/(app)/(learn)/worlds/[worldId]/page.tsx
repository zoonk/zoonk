import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { REPLAY_STEP_PARAM } from "@/lib/situations/replay-place";
import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { listSituationWorlds } from "@zoonk/core/situations/list-situation-worlds";
import { WorldScreen } from "@zoonk/learn/worlds/world-screen";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNotFound } from "../../_components/learn-not-found";
import { WorldRestart } from "./world-restart";

type Props = PageProps<"/[lang]/worlds/[worldId]">;

const HREFS = {
  back: "/plan",
  continue: "/today",
  replay: ({ lessonId, stepId }: { lessonId: string; stepId: string }) =>
    `/learn/${lessonId}?${REPLAY_STEP_PARAM}=${stepId}`,
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your world") };
}

async function WorldBody({ params }: Props) {
  const [{ worldId }, goal] = await Promise.all([params, getCurrentGoal()]);
  const result = goal ? await listSituationWorlds({ goalId: goal.id }) : null;

  const world =
    result?.status === "ready" ? result.worlds.find((item) => item.worldId === worldId) : undefined;

  if (!goal || !world) {
    return <LearnNotFound />;
  }

  return (
    <WorldScreen
      hrefs={HREFS}
      restart={
        (world.decisions.length > 0 || world.dropped.length > 0) && (
          <WorldRestart goalId={goal.id} worldId={world.worldId} />
        )
      }
      subtitle={goal.displayName}
      world={world}
    />
  );
}

export default function WorldPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton aside={false} measure="list" />}>
      <WorldBody {...props} />
    </Suspense>
  );
}
