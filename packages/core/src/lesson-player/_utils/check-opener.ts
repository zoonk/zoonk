import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { recordAnswerOnce } from "../../learner/_utils/answer-once";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { countLessonTakesMovedPast } from "../../spoken-takes/_utils/count-held-takes";
import { type LessonStepCheckOutcome } from "../check-lesson-step";
import { type LessonStepCheckInput } from "../contract";
import { findRunAttempt } from "./answer-recording";
import { checkSaved, toCheckResult } from "./check-results";
import { excuseFixedAnswer, loadStepToCheck } from "./fixed-screens";
import { gradeScreenOnce } from "./grade-screen-once";
import { type findPlayableStepRow, getAnswerSkillId } from "./lesson-rows";
import { lockOpenRun } from "./lesson-runs";
import { type OpenedRun, findClosingOpenerAnswer } from "./opener-run";
import { toReturningAnswer } from "./returning-answer";
import { getStepQuestion } from "./step-question";
import { toStoredAnswer } from "./stored-answer";

/** Checks an opener: it's recorded outside both lessons, so neither one's result changes. */
export async function checkOpener({
  input,
  learner,
  opened,
  receivedAt,
  row,
}: {
  input: LessonStepCheckInput;
  learner: LearnerScope;
  opened: OpenedRun;
  receivedAt: Date;
  row: NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;
}): Promise<LessonStepCheckOutcome> {
  const { userId } = learner;
  const { run } = opened;

  if (input.practiceAction || input.recording || input.retryRound !== undefined) {
    return { status: "invalid" };
  }

  const { attemptId, saved } = await findRunAttempt({
    key: input.attemptId,
    run,
    stepId: row.id,
    userId,
  });

  if (!saved && run.endedAt) {
    return { status: "runEnded" };
  }

  await countLessonTakesMovedPast({
    lessonId: opened.lessonId,
    receivedAt,
    replayed: Boolean(saved),
    userId,
  });

  const loaded = await loadStepToCheck({ row, saved });

  if ("outcome" in loaded) {
    return loaded.outcome;
  }

  const { step } = loaded;
  const { lesson } = row;

  const graded = await gradeScreenOnce({
    answer: toStoredAnswer({ answer: input.answer, language: lesson.targetLanguage, step }),
    attemptId,
    durationMs: input.durationMs,
    lesson,
    step,
    subject: { lessonId: row.lessonId },
    userId,
  });

  if (graded.status !== "ready") {
    return { status: graded.status };
  }

  const { answer, durationMs, verdict } = graded.grade;
  const hasQuestion = getStepQuestion(step) !== null;

  if (saved) {
    return {
      result: checkSaved({ fromCode: true, hasQuestion, saved, verdict }),
      status: "checked",
    };
  }

  const excused = await excuseFixedAnswer({ run, screen: row, verdict });

  if (excused || !verdict.checked) {
    return {
      result: toCheckResult({ savedMistake: false, verdict: excused ?? verdict }),
      status: "checked",
    };
  }

  const outcome = await recordAnswerOnce({
    answer: await toReturningAnswer({
      answer,
      attemptId,
      broughtBackBy: opened.lessonId,
      durationMs,
      learner,
      receivedAt,
      replay: { ...lesson, lessonId: row.lessonId, step },
      skillId: getAnswerSkillId({
        lessonSkillIds: lesson.skills.map((skill) => skill.skillId),
        stepSkillId: row.skillId,
      }),
      timeZone: await getLearnerTimeZone({ timeZone: input.timeZone, userId }),
      usedHelp: input.usedHelp,
      verdict,
    }),
    refuse: async (tx: TransactionClient) =>
      (await lockOpenRun(tx, run.id))
        ? findClosingOpenerAnswer({ client: tx, opened, stepId: row.id, userId })
        : "runEnded",
  });

  if (outcome.status === "refused" && outcome.refusal === "runEnded") {
    return { status: "runEnded" };
  }

  if (outcome.status === "saved") {
    return {
      result: checkSaved({ fromCode: false, hasQuestion, saved: outcome.saved, verdict }),
      status: "checked",
    };
  }

  const savedMistake = outcome.status === "recorded" && outcome.recorded.mistake !== null;
  return { result: toCheckResult({ savedMistake, verdict }), status: "checked" };
}
