import "server-only";
import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type MistakePracticeInput } from "../contract";
import { getMistakePractice } from "../get-mistake-practice";
import { getIdeasId } from "../mistake-drills";
import { practiceScopeKey, roundSteps } from "./practice-round";

export async function startPracticeRound({
  attemptId,
  ideas = false,
  mistakeId,
  run,
  timeZone,
  userId,
}: {
  attemptId?: string;
  ideas?: boolean;
  mistakeId: string;
  run?: MistakePracticeInput & { roundId?: string };
  timeZone: string;
  userId: string;
}) {
  if (!run?.roundId) {
    return true;
  }

  const id = run.roundId;
  const scope = practiceScopeKey(run);

  const existing = await db.query.mistakePracticeRounds.findFirst({ where: { id, userId } });

  if (existing) {
    if (existing.scope !== scope || existing.endedAt || !existing.mistakeIds.includes(mistakeId)) {
      return false;
    }

    if (!ideas) {
      const step = roundSteps(existing).find((candidate) => candidate.mistakeId === mistakeId);
      return !step || step.answerId === attemptId;
    }
  }

  const batch = await getMistakePractice({ ...run, includeAllFormats: true, timeZone });

  if (batch.status !== "ready") {
    return false;
  }

  const entry = batch.practice.find((candidate) => candidate.mistakeId === mistakeId);

  if (!entry) {
    return false;
  }

  const lessonId = entry.ideasFirst && entry.drill.lesson ? getIdeasId(entry.drill.lesson) : null;
  const localDate = getDateInTimeZone({ date: new Date(), timeZone });

  return writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.mistakePracticeRounds.findFirst({
      where: { endedAt: { isNull: true }, scope, userId },
    });

    // A block's run is one run on any day; a notebook run is the day's.
    const sameRun = Boolean(
      current && (run.blockId || current.localDate.getTime() === localDate.getTime()),
    );

    if (current?.id === id) {
      if (!lessonId || current.seenLessonIds.includes(lessonId)) {
        return unchanged(true);
      }

      foundRow(
        await tx
          .update(tables.mistakePracticeRounds)
          .set({
            seenLessonIds: sql`array_append(${tables.mistakePracticeRounds.seenLessonIds}, ${lessonId})`,
          })
          .where(matching.mistakePracticeRounds({ id, userId }))
          .returning({ userId: tables.mistakePracticeRounds.userId }),
      );

      return true;
    }

    if (existing || (current && sameRun && roundSteps(current).length > 0)) {
      return unchanged(false);
    }

    if (current) {
      if (
        sameRun &&
        current.mistakeIds.some((member) =>
          batch.practice.some((candidate) => candidate.mistakeId === member),
        )
      ) {
        return unchanged(false);
      }

      foundRow(
        await tx
          .update(tables.mistakePracticeRounds)
          .set({ endedAt: new Date() })
          .where(matching.mistakePracticeRounds({ id: current.id, userId }))
          .returning({ userId: tables.mistakePracticeRounds.userId }),
      );
    }

    const created = await tx
      .insert(tables.mistakePracticeRounds)
      .values({
        id,
        localDate,
        mistakeIds: batch.practice.map(({ mistakeId: member }) => member),
        scope,
        seenLessonIds: lessonId ? [lessonId] : [],
        userId,
      })
      .onConflictDoNothing();

    return (created.rowCount ?? 0) === 1 || unchanged(false);
  });
}
