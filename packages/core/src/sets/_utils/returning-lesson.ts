import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type FollowUp } from "../../follow-ups/follow-up-contract";
import { readSkillMistakeSignals } from "../../learner/read-skill-mistake-signals";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import {
  SECOND_TAKE_KEY_WHERE,
  getSecondTakeSkillId,
} from "../../library/second-takes/second-take-identity";
import { readLessonRedos } from "../../plans/_utils/lesson-redos";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type PlannedStop } from "./planned-set";
import { type SetFacts } from "./set-facts";

const REDO_KEY = "redo:";
const ANOTHER_WAY_KEY = "anotherWay:";

/** A lesson that comes back at the front of a set: one the learner asked to redo, or a skill taught another way. */
export type ReturningLesson =
  | { kind: "anotherWay"; skillId: string }
  | { kind: "redo"; redoId: string };

export function readReturningKey(key: string): ReturningLesson | null {
  if (key.startsWith(REDO_KEY)) {
    return { kind: "redo", redoId: key.slice(REDO_KEY.length) };
  }

  return key.startsWith(ANOTHER_WAY_KEY)
    ? { kind: "anotherWay", skillId: key.slice(ANOTHER_WAY_KEY.length) }
    : null;
}

/** Whether a stop that brings a lesson back still has it to serve: an undone ask leaves none. */
export function isReturningDue({
  facts,
  returning,
}: {
  facts: Pick<SetFacts, "settings">;
  returning: ReturningLesson;
}): boolean {
  return (
    returning.kind === "anotherWay" ||
    readLessonRedos(facts.settings).some(
      (redo) => redo.id === returning.redoId && redo.status === "pending",
    )
  );
}

/** The block of a lesson that came back, which the player finishes as a replay outside the path. */
export function toReturningPayload({
  lesson,
  returning,
}: {
  lesson: { skills: readonly { skillId: string }[]; title: string };
  returning: ReturningLesson;
}): BlockPayload {
  return returning.kind === "redo"
    ? toBlockPayload({
        lessonRedoId: returning.redoId,
        returning: "asked",
        skillIds: lesson.skills.map((skill) => skill.skillId),
        title: lesson.title,
      })
    : toBlockPayload({
        returning: "anotherWay",
        skillIds: [returning.skillId],
        title: lesson.title,
      });
}

type Input = { facts: SetFacts; now: Date; userId: string };

type Returning = { followUps: FollowUp[]; stop: PlannedStop | null };

function toStop({
  key,
  lesson,
}: {
  key: string;
  lesson: { id: string; title: string };
}): PlannedStop {
  return { key, kind: "lesson", lessonId: lesson.id, planItemId: null, title: lesson.title };
}

/** The oldest lesson the learner asked to redo and hasn't yet, unless the path still holds it ahead. */
async function findAskedRedo(
  tx: TransactionClient,
  { facts, userId }: Input,
): Promise<PlannedStop | null> {
  const ahead = new Set(
    facts.items.flatMap((item) => (item.status === "todo" && item.lessonId ? [item.lessonId] : [])),
  );

  const pending = readLessonRedos(facts.settings).filter(
    (redo) => redo.status === "pending" && !ahead.has(redo.lessonId),
  );

  if (pending.length === 0) {
    return null;
  }

  const lessons = await tx.lesson.findMany({
    select: { id: true, title: true },
    where: {
      ...startableLessonWhere(userId),
      id: { in: pending.map((redo) => redo.lessonId) },
      setAsideAt: null,
    },
  });

  return (
    pending.flatMap((redo) => {
      const lesson = lessons.find((row) => row.id === redo.lessonId);
      return lesson ? [toStop({ key: `${REDO_KEY}${redo.id}`, lesson })] : [];
    })[0] ?? null
  );
}

/**
 * A skill the learner keeps missing after going back to its lesson gets one lesson that teaches it
 * another way: served once it's written, and asked for when it isn't.
 */
async function findSecondTake(tx: TransactionClient, { facts, now, userId }: Input) {
  const signals = await readSkillMistakeSignals({
    db: tx,
    now,
    skillIds: facts.graph.skills.map((skill) => skill.skillId),
    userId,
  });

  const due = [...signals]
    .filter(([, signal]) => signal.dueSecondTake)
    .toSorted(
      ([, first], [, second]) =>
        (second.latestMiss?.answeredAt.getTime() ?? 0) -
        (first.latestMiss?.answeredAt.getTime() ?? 0),
    )
    .map(([skillId]) => skillId);

  if (due.length === 0) {
    return { followUps: [], stop: null };
  }

  const lessons = await tx.lesson.findMany({
    select: {
      _count: { select: { steps: { where: CURRENT_STEPS } } },
      contentStatus: true,
      id: true,
      identityKey: true,
      setAsideAt: true,
      title: true,
    },
    where: {
      ...libraryRowsVisibleTo(userId),
      AND: SECOND_TAKE_KEY_WHERE,
      skills: { some: { skillId: { in: due } } },
    },
  });

  const bySkill = new Map(
    lessons.map((lesson) => [getSecondTakeSkillId(lesson.identityKey), lesson]),
  );

  const offered = await tx.goalSetStop.findMany({
    select: { key: true },
    where: {
      key: { in: due.map((skillId) => `${ANOTHER_WAY_KEY}${skillId}`) },
      set: { goal: { userId } },
    },
  });

  const seen = new Set(offered.map((stop) => stop.key));

  const ready = due.find((skillId) => {
    const lesson = bySkill.get(skillId);

    return (
      lesson?.contentStatus === "completed" &&
      !lesson.setAsideAt &&
      lesson._count.steps > 0 &&
      !seen.has(`${ANOTHER_WAY_KEY}${skillId}`)
    );
  });

  const lesson = ready ? bySkill.get(ready) : undefined;

  // One lesson is asked for at a time: the skill missed last that has none written or failed.
  const unwritten = due.find((skillId) => {
    const row = bySkill.get(skillId);
    return !row || (row.contentStatus === "pending" && !row.setAsideAt);
  });

  return {
    followUps: unwritten
      ? [{ input: { skillId: unwritten, userId }, kind: "writeSecondTake" as const }]
      : [],
    stop: ready && lesson ? toStop({ key: `${ANOTHER_WAY_KEY}${ready}`, lesson }) : null,
  };
}

/**
 * The lesson that comes back at the front of the set of lessons about to open, and what's owed for
 * the next one. A lesson the learner asked for comes before one the mistakes call for, and a set
 * holds one at most, so it stays small.
 */
export async function loadReturningLesson(tx: TransactionClient, input: Input): Promise<Returning> {
  const redo = await findAskedRedo(tx, input);
  const secondTake = await findSecondTake(tx, input);

  return { followUps: secondTake.followUps, stop: redo ?? secondTake.stop };
}
