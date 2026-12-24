import "server-only";
import { found, listOf, prisma } from "@zoonk/db";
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

  const existing = await prisma.orm.public.MistakePracticeRound.where({ id, userId }).first();

  if (existing) {
    if (
      existing.scope !== scope ||
      existing.endedAt ||
      !listOf(existing.mistakeIds).includes(mistakeId)
    ) {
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
    const current = await tx.orm.public.MistakePracticeRound.where({
      endedAt: null,
      scope,
      userId,
    }).first();

    // A block's run is one run on any day; a notebook run is the day's.
    const sameRun = Boolean(
      current && (run.blockId || current.localDate.getTime() === localDate.getTime()),
    );

    if (current?.id === id) {
      if (!lessonId || listOf(current.seenLessonIds).includes(lessonId)) {
        return unchanged(true);
      }

      await found(
        tx.orm.public.MistakePracticeRound.where({ id, userId }).updateAll({
          seenLessonIds: [...listOf(current.seenLessonIds), lessonId],
        }),
      );

      return true;
    }

    if (existing || (current && sameRun && roundSteps(current).length > 0)) {
      return unchanged(false);
    }

    if (current) {
      if (
        sameRun &&
        listOf(current.mistakeIds).some((member) =>
          batch.practice.some((candidate) => candidate.mistakeId === member),
        )
      ) {
        return unchanged(false);
      }

      await found(
        tx.orm.public.MistakePracticeRound.where({ id: current.id, userId }).updateAll({
          endedAt: new Date(),
        }),
      );
    }

    const created = await tx.orm.public.MistakePracticeRound.createAndCount(
      [
        {
          id,
          localDate,
          mistakeIds: batch.practice.map(({ mistakeId: member }) => member),
          scope,
          seenLessonIds: lessonId ? [lessonId] : [],
          userId,
        },
      ],
      { onConflict: "skip" },
    );

    return created === 1 || unchanged(false);
  });
}
