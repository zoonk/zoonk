import "server-only";
import { type GoalKind, type GoalSetStop, prisma } from "@zoonk/db";
import { type CompletionStory, type StoryBeat } from "../../sessions/completion-story-contract";
import { type StopKind } from "../set-contract";
import { type SetClient } from "./set-facts";

type SetDoneBeat = Extract<StoryBeat, { kind: "setDone" }>;

type Over = SetDoneBeat["stops"][number]["status"];

export function toStopKind({
  goalKind,
  kind,
}: {
  goalKind: GoalKind;
  kind: GoalSetStop["kind"];
}): StopKind {
  if (kind !== "phaseEvent") {
    return kind;
  }

  return goalKind === "language" ? "call" : "trickster";
}

function isOver(status: GoalSetStop["status"]): status is Over {
  return status !== "todo";
}

/**
 * What a finished set's screen shows, read from the set as it was left: only what was earned is
 * counted, so a skipped stop keeps its mark and a lesson credited as known adds to neither readout.
 * Null for a set that isn't finished. Reading it again gives the same beat.
 */
export async function loadSetDoneBeat({
  client = prisma,
  setId,
}: {
  client?: SetClient;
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
    nextKind: next ? toStopKind({ goalKind, kind: next.kind }) : null,
    setId: set.id,
    stops: set.stops.flatMap(({ kind, status }) =>
      isOver(status) ? [{ kind: toStopKind({ goalKind, kind }), status }] : [],
    ),
    title: set.title,
  };
}

/**
 * The finished-set beat for the block whose finish ended its set: the stop that was settled last.
 * Null for any other block, so only one completion plays the set's end.
 */
export async function loadBlockSetDone(blockId: string): Promise<SetDoneBeat | null> {
  const stop = await prisma.goalSetStop.findUnique({
    select: {
      finishedAt: true,
      position: true,
      set: {
        select: {
          finishedAt: true,
          id: true,
          stops: { select: { finishedAt: true, position: true } },
        },
      },
    },
    where: { blockId },
  });

  if (!stop?.finishedAt || !stop.set.finishedAt) {
    return null;
  }

  const last = stop.set.stops.toSorted(
    (a, b) =>
      (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0) || b.position - a.position,
  )[0];

  return last?.position === stop.position ? loadSetDoneBeat({ setId: stop.set.id }) : null;
}

/** A story's beats with the finished set's after them, where the task that just ended closed one. */
export async function withSetDone({
  blockId,
  story,
}: {
  blockId: string;
  story: CompletionStory;
}): Promise<CompletionStory> {
  const beat = await loadBlockSetDone(blockId);

  return beat
    ? { ...story, beats: [...story.beats.filter((shown) => shown.kind !== "setDone"), beat] }
    : story;
}
