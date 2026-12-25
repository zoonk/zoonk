import "server-only";
import { type Filter, type MistakePracticeRound, db, foundRow, matching, tables } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { resolveMeasuredOutput } from "../../lesson-player/_utils/resolve-measured-output";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { playedTurns } from "../../lesson-player/lesson-run";
import { NOTHING_REACHED } from "../../sessions/reached";
import { type MistakePracticeAnswerInput } from "../contract";
import { loadMistakeReplays } from "../mistake-replay";
import { getPracticeAnswerScope } from "./practice-answer-scope";
import { readPracticeFeedback } from "./practice-feedback";
import { practiceScopeKey, roundPlace, roundSteps } from "./practice-round";
import { readFixedMistakeIds } from "./practice-runs";
import { visibleMistakeWhere } from "./visible-mistake";

/** Null for one played in turns: each press was judged as it was made, so it has no result to reopen. */
function readCheckedPractice(answer: unknown) {
  const submitted = lessonStepAnswerSchema.safeParse(answer).data;
  return submitted?.kind === "activity" && !playedTurns(submitted) ? submitted : null;
}

export async function practiceReturn(round: MistakePracticeRound | null | undefined) {
  const place = round && roundPlace(round);

  if (!round || !place || !("answerId" in place) || !place.debrief || !place.answerId) {
    return null;
  }

  const { userId } = round;

  const [attempt, mistake] = await Promise.all([
    db.query.attempts.findFirst({ where: { id: place.answerId, userId } }),
    db.query.mistakes.findFirst({ where: { ...visibleMistakeWhere, id: place.mistakeId, userId } }),
  ]);

  if (!attempt || !mistake || attempt.stepId !== mistake.stepId) {
    return null;
  }

  const submitted = readCheckedPractice(attempt.answer);
  const feedback = readPracticeFeedback(attempt);

  if (!submitted || !feedback?.lessonResult) {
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

  const latest = place.retry ?? { answer: submitted.answer, result: feedback.lessonResult };
  const fixedMistakeIds = readFixedMistakeIds(attempt.answer);
  const fixed = fixedMistakeIds.includes(mistake.id);

  return {
    entry: { ...mistake, replay },
    submitted: {
      answer: latest.answer,
      feedback: {
        ...feedback,
        answerId: attempt.id,
        fixed,
        fixedMistakeIds,
        isCorrect: attempt.isCorrect,
        lessonResult: latest.result,
        mistakeStatus: mistake.status,
        reached: NOTHING_REACHED,
        requiresLaterDay: attempt.isCorrect && !fixed,
      },
    },
  };
}

export async function retryNotebookPractice({
  input,
  learner,
  mistakeId,
}: {
  input: Extract<MistakePracticeAnswerInput, { stepId: string }>;
  learner: LearnerScope;
  mistakeId: string;
}) {
  const { userId } = learner;
  const roundId = input.run?.roundId;

  if (!roundId || !input.run || !("kind" in input.answer) || input.answer.kind !== "activity") {
    return null;
  }

  // The run on a company's site is one of its goals', so another goal's run isn't found there.
  if (!(await getPracticeAnswerScope({ ...input.run, learner, mistakeId }))) {
    return null;
  }

  const scope = practiceScopeKey(input.run);

  const where = {
    endedAt: { isNull: true },
    id: roundId,
    scope,
    userId,
  } satisfies Filter<"mistakePracticeRounds">;

  const round = await db.query.mistakePracticeRounds.findFirst({ where });

  const prior = await practiceReturn(round);

  if (
    !prior ||
    prior.entry.id !== mistakeId ||
    prior.entry.replay.lesson.step.id !== input.stepId
  ) {
    return null;
  }

  const { lesson } = prior.entry.replay;
  const { step } = lesson;

  const answer = await resolveMeasuredOutput({
    answer: toStoredAnswer({ answer: input.answer, language: lesson.targetLanguage, step }),
    step,
    userId,
  });

  if (answer?.kind !== "activity") {
    return null;
  }

  const verdict = await gradeLessonAnswer({ answer, lesson, step, useModel: false, userId });

  if (!verdict) {
    return null;
  }

  const result = toCheckResult({ savedMistake: false, verdict });

  return writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.mistakePracticeRounds.findFirst({ where });
    const place = current && roundPlace(current);

    if (
      !current ||
      !place ||
      !("answerId" in place) ||
      !place.debrief ||
      place.answerId !== prior.submitted.feedback.answerId
    ) {
      return unchanged(null);
    }

    foundRow(
      await tx
        .update(tables.mistakePracticeRounds)
        .set({
          steps: [
            ...roundSteps(current).slice(0, -1),
            { ...place, retry: { answer: answer.answer, result } },
          ],
        })
        .where(matching.mistakePracticeRounds({ id: roundId, userId }))
        .returning({ userId: tables.mistakePracticeRounds.userId }),
    );

    return { ...prior.submitted.feedback, lessonResult: result };
  });
}
