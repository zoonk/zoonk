import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type OnPathLessonStates } from "../../plans/path/open-lesson-states";
import { SET_LESSONS } from "./cut-set";
import { writeOpenLessonStates } from "./open-lesson-states";
import { saveSetStops } from "./open-set";
import { planNextSet } from "./planned-set";
import { readReturningKey } from "./returning-lesson";
import { type SetFacts, loadSetFacts } from "./set-facts";

/** The open set planned again as if its lessons hadn't started, from the sets already finished. */
export function replanOpenSet(facts: SetFacts, lessonKeys: ReadonlySet<string>) {
  return planNextSet({
    ...facts,
    items: facts.items.map((item) =>
      lessonKeys.has(item.key) ? { ...item, status: "todo" } : item,
    ),
    longTask: null,
    sets: facts.sets.filter((past) => past.finishedAt !== null),
  });
}

/** Replay the cut from before these lessons were studied, without changing a saved lesson or its position. */
export function planSetExtension(facts: SetFacts) {
  const set = facts.openSet;

  if (!set || set.kind !== "lessons" || facts.oldLayout) {
    return null;
  }

  const closing = set.stops.find((stop) => stop.kind !== "lesson");

  if (closing && (closing.blockId || closing.status !== "todo" || closing.kind === "phaseEvent")) {
    return null;
  }

  const lessons = set.stops.filter((stop) => stop.kind === "lesson" && !readReturningKey(stop.key));

  if (lessons.length >= SET_LESSONS || !lessons.some((stop) => stop.status === "todo")) {
    return null;
  }

  const plan = replanOpenSet(facts, new Set(lessons.map((stop) => stop.key)));

  if (
    plan.status !== "set" ||
    plan.set.phase !== set.phase ||
    lessons.some((stop, index) => stop.key !== plan.set.stops[index]?.key)
  ) {
    return null;
  }

  const added = plan.set.stops.slice(lessons.length).filter((stop) => stop.kind === "lesson");
  const event = plan.set.stops.find((stop) => stop.kind === "phaseEvent");
  return added.length > 0 ? { added, closing, event, set } : null;
}

export async function fillOpenSet(tx: TransactionClient, facts: SetFacts) {
  const extension = planSetExtension(facts);

  if (!extension) {
    return;
  }

  const { added, closing, event, set } = extension;
  const offset = closing?.position ?? set.stops.length;

  if (closing) {
    await tx.goalSetStop.update({
      data: {
        ...(event && { key: event.key, kind: event.kind, planItemId: event.planItemId }),
        position: offset + added.length,
      },
      where: { id: closing.id },
    });
  }

  await saveSetStops(tx, { offset, set, stops: added });
}

export const writeOutlinedLessonStates: OnPathLessonStates = async (tx, input) => {
  await writeOpenLessonStates(tx, input);

  const pending = input.lessons.filter(
    (lesson) => lesson.status === "todo" && !readReturningKey(lesson.key),
  );

  if (pending.length === 0 || pending.length >= SET_LESSONS) {
    return;
  }

  const goal = await tx.goal.findUniqueOrThrow({ where: { id: input.goalId } });
  const facts = await loadSetFacts({ client: tx, goal, now: new Date() });

  if (facts) {
    await fillOpenSet(tx, facts);
  }
};
