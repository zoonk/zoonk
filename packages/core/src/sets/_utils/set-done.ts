import "server-only";
import { type GoalKind, type GoalSetStop, prisma } from "@zoonk/db";
import { hasTrickster } from "../../checkpoints/checkpoint-rules";
import { type StoryBeat } from "../../sessions/completion-story-contract";
import { type StopKind } from "../set-contract";
import { type SetClient } from "./set-facts";

type SetDoneBeat = Extract<StoryBeat, { kind: "setDone" }>;

type Over = SetDoneBeat["stops"][number]["status"];

function toStopKind({
  goalKind,
  kind,
}: {
  goalKind: GoalKind;
  kind: GoalSetStop["kind"];
}): StopKind {
  if (kind !== "phaseEvent" && kind !== "trickster") {
    return kind;
  }

  if (hasTrickster(goalKind)) {
    return "trickster";
  }

  return kind === "phaseEvent" ? "call" : "practice";
}

function getNextKind({
  goalFinished,
  goalKind,
  next,
}: {
  goalFinished: boolean;
  goalKind: GoalKind;
  next: Pick<GoalSetStop, "kind"> | undefined;
}): StopKind | null {
  if (next) {
    return toStopKind({ goalKind, kind: next.kind });
  }

  return goalFinished ? null : "lesson";
}

function isOver(status: GoalSetStop["status"]): status is Over {
  return status !== "todo";
}

/**
 * What a finished set's screen shows, read from the set as it was left: only what was earned is
 * counted, so a skipped stop keeps its mark and a lesson credited as known adds to neither readout.
 * Its line runs on to the next set's first stop, or to a lesson when the next set waits for its
 * lessons to be written; it ends only for a goal with nothing left. Null for a set that isn't
 * finished.
 */
export async function loadSetDoneBeat({
  client = prisma,
  goalFinished,
  setId,
}: {
  client?: SetClient;
  goalFinished: boolean;
  setId: string;
}): Promise<SetDoneBeat | null> {
  const set = await client.goalSet.findUnique({
    include: {
      goal: { select: { kind: true } },
      stops: { include: { block: { select: { brainPower: true } } }, orderBy: { position: "asc" } },
    },
    where: { id: setId },
  });

  if (!set?.finishedAt) {
    return null;
  }

  const following = await client.goalSet.findFirst({
    include: { stops: { orderBy: { position: "asc" }, take: 1 } },
    orderBy: { openedAt: "asc" },
    where: { goalId: set.goalId, id: { not: set.id }, openedAt: { gte: set.finishedAt } },
  });

  const [next] = following?.stops ?? [];
  const goalKind = set.goal.kind;
  const done = set.stops.filter((stop) => stop.status === "done");

  return {
    brainPower: done.reduce((sum, stop) => sum + (stop.block?.brainPower ?? stop.brainPower), 0),
    id: `setDone:${set.id}`,
    kind: "setDone",
    lessonsDone: done.filter((stop) => stop.kind === "lesson").length,
    nextKind: getNextKind({ goalFinished, goalKind, next }),
    setId: set.id,
    stops: set.stops.flatMap(({ kind, status }) =>
      isOver(status) ? [{ kind: toStopKind({ goalKind, kind }), status }] : [],
    ),
    title: set.title,
  };
}
