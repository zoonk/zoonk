import "server-only";
import { type OnPathLessonStates } from "../../plans/path/open-lesson-states";
import { settleOpenSet } from "./settle-stop";

/**
 * Writes what a plan change found about the lessons of a goal's open set onto their stops: one a
 * test or a placement found known leaves the set as known, one held back for its quality is passed
 * over, and one an undo brought back is to do again. A lesson already studied or skipped by the
 * learner keeps its stop. When no stop is left, the set is finished and the next one opens.
 */
export const writeOpenLessonStates: OnPathLessonStates = async (tx, { goalId, lessons }) => {
  const now = new Date();

  const open = await tx.goalSet.findFirst({
    select: { stops: { select: { id: true, key: true, status: true }, where: { kind: "lesson" } } },
    where: { finishedAt: null, goalId },
  });

  const changes = (open?.stops ?? []).flatMap((stop) => {
    const found = lessons.find((lesson) => lesson.key === stop.key);
    const movable = stop.status === "todo" || stop.status === "known";

    return found && movable && found.status !== stop.status
      ? [{ id: stop.id, status: found.status }]
      : [];
  });

  for (const [status, stops] of Map.groupBy(changes, (change) => change.status)) {
    // oxlint-disable-next-line no-await-in-loop -- One statement per status, in turn on the transaction's one connection.
    await tx.goalSetStop.updateMany({
      data: { finishedAt: status === "todo" ? null : now, status },
      where: { id: { in: stops.map((stop) => stop.id) } },
    });
  }

  await settleOpenSet(tx, { goalId, now });
};
