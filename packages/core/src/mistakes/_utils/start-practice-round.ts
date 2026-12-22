import "server-only";
import { prisma } from "@zoonk/db";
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

  const existing = await prisma.mistakePracticeRound.findUnique({
    where: { userId_id: { id, userId } },
  });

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
    const current = await tx.mistakePracticeRound.findFirst({
      where: { endedAt: null, scope, userId },
    });

    // A block's run is one run on any day; a notebook run is the day's.
    const sameRun = Boolean(
      current && (run.blockId || current.localDate.getTime() === localDate.getTime()),
    );

    if (current?.id === id) {
      if (!lessonId || current.seenLessonIds.includes(lessonId)) {
        return unchanged(true);
      }

      await tx.mistakePracticeRound.update({
        data: { seenLessonIds: { push: lessonId } },
        where: { userId_id: { id, userId } },
      });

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

      await tx.mistakePracticeRound.update({
        data: { endedAt: new Date() },
        where: { userId_id: { id: current.id, userId } },
      });
    }

    const created = await tx.mistakePracticeRound.createMany({
      data: {
        id,
        localDate,
        mistakeIds: batch.practice.map(({ mistakeId: member }) => member),
        scope,
        seenLessonIds: lessonId ? [lessonId] : [],
        userId,
      },
      skipDuplicates: true,
    });

    return created.count === 1 || unchanged(false);
  });
}
