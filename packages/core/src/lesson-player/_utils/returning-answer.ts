import "server-only";
import { findRecognizedWords } from "../../language/words/find-recognized-words";
import { toLineRecall } from "../../language/words/line-recall";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { type MistakeLessonReplay } from "../../mistakes/mistake-replay";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { type LessonStepAnswer } from "../contract";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { getAnsweredKind, lessonMistakeSnapshot } from "./lesson-mistake-snapshot";

/**
 * What an answer to a screen brought back records: one on its own, never its lesson's, which moves
 * the words it recalled and fixes the screen's open mistake.
 */
export async function toReturningAnswer({
  answer,
  broughtBackBy,
  durationMs,
  learner,
  receivedAt,
  replay: { lessonId, step, ...lesson },
  usedHelp,
  verdict,
  ...recorded
}: {
  answer: LessonStepAnswer;
  attemptId: string;
  /** The lesson it opened, or the block it was part of. */
  broughtBackBy: string;
  durationMs: number;
  learner: LearnerScope;
  receivedAt: Date;
  replay: MistakeLessonReplay;
  skillId: string | null;
  timeZone: string;
  usedHelp?: boolean;
  verdict: LessonAnswerVerdict;
}): Promise<LearnerAnswer> {
  const { language, targetLanguage } = lesson;
  const { isCorrect, score, spelling } = verdict;

  const snapshot = lessonMistakeSnapshot({
    answeredKind: getAnsweredKind({ answer, kind: step.kind }),
    lesson: { ...lesson, id: lessonId },
    step,
    verdict,
  });

  const line = toLineRecall({ answer, isCorrect, language: targetLanguage, spelling, step });

  const learnedIds = line
    ? []
    : await findRecognizedWords({ answer, learner, lesson, now: receivedAt, step });

  return {
    ...recorded,
    answer: { ...answer, [BROUGHT_BACK_BY]: broughtBackBy },
    answeredAt: receivedAt,
    evidence: "independent",
    graded: { durationMs, isCorrect, score, usedHint: usedHelp ?? false },
    language,
    mistake: snapshot ? { questionText: snapshot.question, snapshot } : null,
    purpose: "learning",
    recall:
      line ??
      (targetLanguage && learnedIds.length > 0
        ? { isRight: isCorrect, language: targetLanguage, learnedIds }
        : null),
    stepId: step.id,
    targetLanguage,
    userId: learner.userId,
  };
}
