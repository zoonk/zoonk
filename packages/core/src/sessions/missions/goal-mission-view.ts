import { type z } from "zod";
import { type GoalAgenda, type GoalStop } from "../../sets/set-contract";
import { type goalMissionSchema } from "../mission-contract";
import { type MissionPick } from "./catalog";
import { getStopMission, listStopsLeft } from "./pick-goal-missions";

export type GoalMission = z.infer<typeof goalMissionSchema>;

type GoalMissionOpens = NonNullable<GoalMission["opens"]>;

function findMissionStop({
  next,
  pick,
}: {
  next: GoalAgenda;
  pick: MissionPick;
}): GoalStop | undefined {
  const matches = listStopsLeft(next).filter((stop) =>
    pick.kind === "finishChapter"
      ? stop.lessonId !== null && pick.anchor.lessonIds?.includes(stop.lessonId)
      : getStopMission(stop) === pick.kind,
  );

  return matches.find((stop) => !stop.hold) ?? matches[0];
}

function toStopOpens({
  goalId,
  next,
  stop,
}: {
  goalId: string;
  next: GoalAgenda;
  stop: GoalStop;
}): GoalMissionOpens | undefined {
  return stop.status === "later" || next.status !== "set"
    ? undefined
    : { goalId, kind: "stop", setId: next.set.id, stopKey: stop.key };
}

/** Work outside the set keeps where it opens; a day saved with blocks planned ahead may name one. */
function getOutsideOpens({ opens }: MissionPick): GoalMissionOpens | undefined {
  return opens?.kind === "block" ? undefined : opens;
}

function getDetail({
  pick,
  stop,
}: {
  pick: MissionPick;
  stop: GoalStop | undefined;
}): GoalMission["detail"] {
  const { areaTitle, chapterTitle } = pick.detail ?? {};

  const count =
    pick.kind === "finishChapter" ? pick.total : stop?.kind === "review" && stop.questions;

  const detail = {
    ...(areaTitle && { areaTitle }),
    ...(chapterTitle && { chapterTitle }),
    ...(count && { count }),
    ...(stop?.title && { title: stop.title }),
  };

  return Object.keys(detail).length > 0 ? detail : undefined;
}

/**
 * A mission as it stands. One still to do is left out once nothing the learner can open completes
 * it, such as after they skip its stop.
 */
export function toGoalMission({
  done: counted,
  goalId,
  next,
  pick,
}: {
  done: number;
  goalId: string;
  next: GoalAgenda;
  pick: MissionPick;
}): GoalMission | null {
  const done = Math.min(pick.total, Math.max(pick.done ?? 0, counted));
  const isDone = done >= pick.total;
  const stop = isDone ? undefined : findMissionStop({ next, pick });
  const outside = getOutsideOpens(pick);

  if (!isDone && !stop && !outside) {
    return null;
  }

  const opens = stop ? toStopOpens({ goalId, next, stop }) : outside;
  const detail = getDetail({ pick, stop });

  return {
    ...(detail && { detail }),
    done,
    ...(pick.firstStep && { firstStep: true }),
    kind: pick.kind,
    ...(opens && { opens }),
    status: isDone ? "done" : "todo",
    total: pick.total,
  };
}
