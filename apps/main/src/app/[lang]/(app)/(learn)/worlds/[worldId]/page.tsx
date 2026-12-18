import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { listSituationWorlds } from "@zoonk/core/situations/list-situation-worlds";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNotFound } from "../../_components/learn-not-found";
import { WorldClient } from "./world-client";

type Props = PageProps<"/[lang]/worlds/[worldId]">;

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

  return <WorldClient goalId={goal.id} subtitle={goal.displayName} world={world} />;
}

export default function WorldPage(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton aside={false} measure="list" />}>
      <WorldBody {...props} />
    </Suspense>
  );
}
