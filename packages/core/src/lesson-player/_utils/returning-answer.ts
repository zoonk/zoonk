import "server-only";
import { findRecognizedWords } from "../../language/words/find-recognized-words";
import { type GivenAnswer, toLineRecall } from "../../language/words/line-recall";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import { type LessonReplay } from "../../mistakes/mistake-replay";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { getAnsweredKind, lessonMistakeSnapshot } from "./lesson-mistake-snapshot";

/**
 * What an answer to a screen brought back records: one on its own, never its lesson's, which moves
 * the words it recalled and fixes the screen's open mistake. Null when nobody could check it, since
 * it says nothing about what the learner knows: it's never saved, and they go on.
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
  answer: GivenAnswer;
  attemptId: string;
  /** The lesson it opened, or the block it was part of. */
  broughtBackBy: string;
  durationMs: number;
  learner: LearnerScope;
  receivedAt: Date;
  replay: LessonReplay;
  skillId: string | null;
  timeZone: string;
  usedHelp?: boolean;
  verdict: LessonAnswerVerdict;
}): Promise<LearnerAnswer | null> {
  if (!verdict.checked) {
    return null;
  }

  const { language, targetLanguage } = lesson;
  const { isCorrect, score, spelling } = verdict;

  const snapshot = lessonMistakeSnapshot({
    answeredKind: "kind" in answer ? getAnsweredKind({ answer, kind: step.kind }) : step.kind,
    lesson: { ...lesson, id: lessonId },
    step,
    verdict,
  });

  const line = toLineRecall({
    answer,
    isCorrect,
    language: targetLanguage,
    looked: usedHelp,
    spelling,
    step,
  });

  const learnedIds = line
    ? []
    : await findRecognizedWords({ learner, lesson, now: receivedAt, step });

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
