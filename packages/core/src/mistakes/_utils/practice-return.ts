import "server-only";
import { type MistakePracticeRound, prisma } from "@zoonk/db";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { NOTHING_REACHED } from "../../sessions/reached";
import { loadMistakeReplays } from "../mistake-replay";
import { readPracticeFeedback } from "./practice-feedback";
import { roundPlace } from "./practice-round";
import { readFixedMistakeIds } from "./practice-runs";
import { visibleMistakeWhere } from "./visible-mistake";

export async function practiceReturn(round: MistakePracticeRound | null) {
  const place = round && roundPlace(round);

  if (!round || !place || !("answerId" in place) || !place.debrief || !place.answerId) {
    return null;
  }

  const { userId } = round;

  const [attempt, mistake] = await Promise.all([
    prisma.attempt.findFirst({ where: { id: place.answerId, userId } }),
    prisma.mistake.findFirst({ where: { ...visibleMistakeWhere, id: place.mistakeId, userId } }),
  ]);

  if (!attempt || !mistake || attempt.stepId !== mistake.stepId) {
    return null;
  }

  const submitted = lessonStepAnswerSchema.safeParse(attempt.answer).data;
  const feedback = readPracticeFeedback(attempt);

  if (submitted?.kind !== "activity" || !feedback?.lessonResult) {
    return null;
  }

  const replays = await loadMistakeReplays({ mistakes: [mistake], userId });
  const replay = replays.get(mistake.id);

  if (
    replay?.kind !== "lesson" ||
    replay.lesson.step.kind !== "activity" ||
    !replay.lesson.step.content.practice
  ) {
    return null;
  }

  const fixedMistakeIds = readFixedMistakeIds(attempt.answer);
  const fixed = fixedMistakeIds.includes(mistake.id);

  return {
    entry: { ...mistake, replay },
    submitted: {
      answer: submitted.answer,
      feedback: {
        ...feedback,
        answerId: attempt.id,
        fixed,
        fixedMistakeIds,
        isCorrect: attempt.isCorrect,
        mistakeStatus: mistake.status,
        reached: NOTHING_REACHED,
        requiresLaterDay: attempt.isCorrect && !fixed,
      },
    },
  };
}
