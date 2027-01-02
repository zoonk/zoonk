import "server-only";
import {
  findPronunciationReviewWords,
  schedulePronunciationReviews,
} from "../language/pronunciation/schedule-pronunciation-reviews";
import { toSpokenRecall } from "../language/words/line-recall";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { gradeCachedRecording } from "../library/language/_utils/grade-cached-recording";
import { readSpokenGrade } from "../library/language/_utils/grade-spoken-recording";
import { readFromMemory } from "../library/language/_utils/read-from-memory";
import { type SpokenAudio, isValidSpokenAudio } from "../library/language/_utils/spoken-audio";
import { toSpokenMistake } from "../library/language/_utils/spoken-mistake";
import { TakeClips } from "../library/language/_utils/take-clips";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
} from "../library/language/spoken-answer-contract";
import { BROUGHT_BACK_BY } from "../mistakes/practice-answer";
import { type FoundBlockScreen, findBlockScreen } from "./_utils/block-screens";
import { recordSessionAttempt } from "./_utils/record-session-attempt";

async function recordTake({
  fields,
  found: { blockId, screen, session, timeZone, userId },
  grade,
}: {
  fields: SpokenAnswerFields;
  found: FoundBlockScreen;
  grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">;
}) {
  const { itemId, lesson, skillId } = screen;
  const { step } = lesson;

  if (step.kind !== "spokenAnswer") {
    return { status: "notFound" as const };
  }

  const { language: targetLanguage, prompt, romanization = null, targetText } = step.content;

  const reviewWords = await findPronunciationReviewWords({
    lessonId: lesson.lessonId,
    missedIn: { line: targetText, romanization },
    targetLanguage,
    words: grade.wordsToPractice.map((word) => word.text),
  });

  return recordSessionAttempt({
    blockId,
    input: {
      answer: { [BROUGHT_BACK_BY]: blockId, kind: "spoken", transcript: grade.transcript },
      attemptId: itemId,
      evidence: "independent",
      graded: {
        durationMs: fields.practiceDurationMs ?? fields.durationMs,
        isCorrect: grade.isCorrect,
        score: grade.score,
        usedHint: fields.usedHelp ?? false,
      },
      itemId,
      language: lesson.language,
      mistake: toSpokenMistake({
        explanation: grade.explanation,
        prompt,
        replay: { kind: "lesson", lesson },
        targetText,
        transcript: grade.transcript,
      }),
      purpose: "learning",
      recall: toSpokenRecall({
        grade,
        language: targetLanguage,
        line: targetText,
        usedHelp: step.fromMemory && (fields.usedHelp ?? false),
      }),
      skillId,
      stepId: step.id,
      studySessionId: session.id,
      targetLanguage: lesson.targetLanguage,
      timeZone,
      userId,
    },
    withAnswer: async (transaction, attempt) => {
      if (reviewWords) {
        await schedulePronunciationReviews(transaction, {
          found: reviewWords,
          now: attempt.answeredAt,
          timeZone,
          userId,
          userLanguage: lesson.language,
        });
      }
    },
  });
}

/**
 * A recording that answers a question of an active block on its speaking screen, graded once: the
 * same take sent again gets its saved grade without a second help check.
 */
export async function gradeBlockRecording({
  audio,
  fields,
  stepId,
}: {
  audio: SpokenAudio;
  fields: SpokenAnswerFields;
  stepId: string;
}): Promise<GradeSpokenAnswerResult> {
  const { attemptId, blockId, studySessionId, timeZone } = fields;

  if (!attemptId || !blockId || !studySessionId) {
    return { status: "notFound" };
  }

  const found = await findBlockScreen({
    blockId,
    isAsked: ({ lesson: { step } }) => step.id === stepId && step.kind === "spokenAnswer",
    sessionId: studySessionId,
    timeZone,
  });

  if (found.status !== "ready") {
    return found;
  }

  const { isActive, screen, userId } = found;
  const { language: learnerLanguage, lessonId, step } = screen.lesson;

  if (!isActive || step.kind !== "spokenAnswer") {
    return { status: "notFound" };
  }

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "invalidAudio" };
  }

  const { content } = step;
  const clips = new TakeClips();

  const graded = await gradeCachedRecording({
    attemptId: getAnswerAttemptId({
      key: attemptId,
      questionId: `block-screen:${screen.itemId}`,
      userId,
    }),
    audio,
    cacheExplanation: false,
    clips,
    fromMemory: readFromMemory({
      opened: Boolean(step.fromMemory),
      step,
      usedHelp: fields.usedHelp,
    }),
    micStartupMs: fields.micStartupMs,
    step: {
      id: step.id,
      learnerLanguage,
      lessonId,
      romanization: content.romanization,
      storedContent: content,
      targetLanguage: content.language,
      targetText: content.targetText,
    },
    userId,
  });

  if (graded.status !== "graded") {
    return "charged" in graded ? { status: graded.status } : graded;
  }

  const { grade } = graded;
  const recorded = await recordTake({ fields, found, grade });

  if (recorded.status !== "ready" && recorded.status !== "alreadyAnswered") {
    return { status: "notFound" };
  }

  return readSpokenGrade(
    {
      grade: {
        ...grade,
        attemptId: screen.itemId,
        disputeId: null,
        wordsToPractice: clips.forWords(grade.wordsToPractice),
      },
      status: "graded",
    },
    { language: content.language, userId },
  );
}
