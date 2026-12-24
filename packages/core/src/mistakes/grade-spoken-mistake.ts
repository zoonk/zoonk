import "server-only";
import { type Mistake, prisma } from "@zoonk/db";
import { findSavedAttempt, getAnswerAttemptId } from "../learner/_utils/answer-once";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { runAnswerGrade } from "../learner/_utils/run-answer-grade";
import { toCheckResult } from "../lesson-player/_utils/check-results";
import { type PlayableLibraryStep } from "../lesson-player/playable-lesson";
import {
  gradeSpokenRecording,
  readSpokenGrade,
} from "../library/language/_utils/grade-spoken-recording";
import { type SpokenAudio, isValidSpokenAudio } from "../library/language/_utils/spoken-audio";
import { TakeClips } from "../library/language/_utils/take-clips";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
  recordingGradeSchema,
} from "../library/language/spoken-answer-contract";
import { saveDayBeforeActivity } from "../sessions/save-day-before-activity";
import {
  type GradedRecording,
  gradedRecordingSchema,
  holdSpokenTake,
  namesGradedRecording,
} from "../spoken-takes/_utils/held-takes";
import { getPracticeAnswerScope } from "./_utils/practice-answer-scope";
import { countRunSoFar, finishPracticeAnswer } from "./_utils/practice-feedback";
import { recordRoundStep } from "./_utils/practice-round";
import { heldPracticeFeedback, recordSpokenPracticeAnswer } from "./_utils/record-spoken-practice";
import { type RecordingInput, replaySpokenPractice } from "./_utils/spoken-practice-grade";
import { startPracticeRound } from "./_utils/start-practice-round";
import { mistakesOf, visibleMistakeWhere } from "./_utils/visible-mistake";
import { applyDrillRules } from "./drill-answer";
import { getDrillKind } from "./mistake-drills";
import { type MistakeLessonReplay, loadMistakeReplay } from "./mistake-replay";
import { type MistakePracticeFeedback } from "./practice-feedback";

export async function gradeSpokenMistake({
  audio,
  fields,
  stepId,
}: {
  audio: SpokenAudio;
  fields: SpokenAnswerFields;
  stepId: string;
}): Promise<GradeSpokenAnswerResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  if (!fields.mistakeId || !fields.attemptId) {
    return { status: "notFound" };
  }

  const { userId } = learner;

  const mistake = await prisma.orm.public.Mistake.where(visibleMistakeWhere)
    .where(mistakesOf(learner))
    .where({ id: fields.mistakeId })
    .first();

  if (!mistake) {
    return { status: "notFound" };
  }

  const attemptId = getAnswerAttemptId({
    key: fields.attemptId,
    questionId: `spoken:${mistake.id}`,
    userId,
  });

  const [saved, scope] = await Promise.all([
    findSavedAttempt({ attemptId, userId }),
    getPracticeAnswerScope({ ...fields, learner, mistakeId: mistake.id }),
  ]);

  if (!scope) {
    return { status: "notFound" };
  }

  const input = {
    run: {
      answerIds: fields.answerIds ?? [],
      blockId: fields.blockId,
      goalId: scope.goalId,
      mockId: fields.mockId,
      roundId: fields.roundId,
      skillId: fields.skillId,
    },
    timeZone: scope.timeZone,
  };

  const recorded = saved
    ? await replaySpokenPractice({ attempt: saved, input, mistakeId: mistake.id })
    : null;

  if (recorded && saved) {
    return readSpokenGrade(recorded, { language: saved.targetLanguage, userId });
  }

  const replay = await loadMistakeReplay({ mistake, userId });

  if (
    (!saved && mistake.status !== "open") ||
    replay?.kind !== "lesson" ||
    replay.lesson.step.kind !== "spokenAnswer" ||
    replay.lesson.step.id !== stepId
  ) {
    return { status: "notFound" };
  }

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "invalidAudio" };
  }

  const started = await startPracticeRound({ ...input, attemptId, mistakeId: mistake.id, userId });

  if (!started) {
    return { status: "notFound" };
  }

  const clips = new TakeClips();

  const result = await gradeOpenRecording({
    attemptId,
    audio,
    clips,
    fields,
    input,
    lesson: replay.lesson,
    mistake,
    step: replay.lesson.step,
    userId,
  });

  return readSpokenGrade(result, { clips, language: replay.lesson.targetLanguage, userId });
}

type SpokenPractice = {
  attemptId: string;
  fields: SpokenAnswerFields;
  input: RecordingInput;
  lesson: MistakeLessonReplay;
  mistake: Mistake;
  step: Extract<PlayableLibraryStep, { kind: "spokenAnswer" }>;
  userId: string;
};

async function gradeOpenRecording({
  attemptId,
  audio,
  clips,
  fields,
  input,
  lesson,
  mistake,
  step,
  userId,
}: SpokenPractice & { audio: SpokenAudio; clips: TakeClips }): Promise<GradeSpokenAnswerResult> {
  const graded = await runAnswerGrade({
    acceptsSaved: (saved) => namesGradedRecording(saved, "graded"),
    attemptId,
    cacheWithoutModelClaim: true,
    grade: async () => {
      const result = await gradeSpokenRecording({
        audio,
        cacheExplanation: false,
        clips,
        micStartupMs: fields.micStartupMs,
        step: {
          id: step.id,
          learnerLanguage: lesson.language,
          lessonId: lesson.lessonId,
          romanization: step.content.romanization,
          storedContent: step.content,
          targetLanguage: step.content.language,
          targetText: step.content.targetText,
        },
        userId,
      });

      if ("refusal" in result) {
        return result;
      }

      if (result.status === "graded" && !result.grade.isCorrect && input.run?.answerIds.length) {
        await countRunSoFar({ heldScope: "named", input, userId });
      }

      return { result };
    },
    questionId: step.id,
    userId,
  });

  if (graded.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  if (graded.status !== "ready") {
    const limited = graded.status === "limitReached" || graded.status === "signUpRequired";

    if (fields.blockId && limited) {
      await countRunSoFar({ input, userId });
    }

    return graded;
  }

  if (graded.result.status === "missedStart") {
    return { status: "missedStart" };
  }

  // A cached null grade also represents silence.
  if (graded.result.status === "noSpeech" || graded.result.grade === null) {
    return { status: "noSpeech" };
  }

  return recordSpokenPractice({
    attemptId,
    fields,
    grade: recordingGradeSchema.parse(graded.result.grade),
    input,
    lesson,
    mistake,
    recording: gradedRecordingSchema.parse(graded.result.recording),
    step,
    userId,
  });
}

async function recordSpokenPractice({
  attemptId,
  fields,
  grade,
  input,
  lesson,
  mistake,
  recording,
  step,
  userId,
}: SpokenPractice & {
  grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">;
  recording: GradedRecording;
}): Promise<GradeSpokenAnswerResult> {
  const drilled = applyDrillRules({
    drill: { kind: getDrillKind(mistake.cause) },
    isCorrect: grade.isCorrect,
    misconception: null,
  });

  const { timeZone } = input;
  await saveDayBeforeActivity({ goalId: input.run?.goalId, timeZone, userId });

  const lessonResult = toCheckResult({
    savedMistake: false,
    verdict: {
      answerText: grade.transcript,
      checked: true,
      correctAnswer: drilled.isCorrect ? null : step.content.targetText,
      corrections: [],
      expected: null,
      feedback: grade.explanation,
      isCorrect: drilled.isCorrect,
      keyPoints: null,
      score: grade.score,
      spelling: null,
    },
  });

  const feedback = {
    correctAnswer: null,
    explanation: grade.explanation,
    lessonResult,
    trap: drilled.trap,
    workedSteps: [],
  };

  const answer = {
    answeredAt: new Date().toISOString(),
    durationMs: fields.practiceDurationMs ?? fields.durationMs,
    explanation: grade.explanation,
    feedback,
    isCorrect: drilled.isCorrect,
    lesson,
    practiceBlockId: input.run?.blockId ?? null,
    run: input.run ?? null,
    score: grade.score,
    timeZone,
    transcript: grade.transcript,
    wordsToPractice: grade.wordsToPractice.map((word) => word.text),
  };

  const graded = (practice: MistakePracticeFeedback, disputeId: string | null) => ({
    grade: { ...grade, attemptId, disputeId, practice },
    status: "graded" as const,
  });

  if (!drilled.isCorrect) {
    const held = await holdSpokenTake({
      canHold: (tx) =>
        recordRoundStep(tx, { answerId: attemptId, mistakeId: mistake.id, run: input.run, userId }),
      context: answer,
      id: attemptId,
      language: step.content.language,
      practiceBlockId: answer.practiceBlockId,
      questionId: mistake.id,
      recording,
      saidAt: new Date(answer.answeredAt),
      startsPractice: input.run?.blockId ? undefined : { goalId: input.run?.goalId, timeZone },
      surface: "replay",
      targetText: step.content.targetText,
      transcript: grade.transcript,
      userId,
      userLanguage: lesson.language,
      words: grade.words,
    });

    if (held === "unavailable") {
      return { status: "notFound" };
    }

    if (held === "held") {
      return graded(heldPracticeFeedback({ attemptId, feedback, mistake }), attemptId);
    }
  }

  const outcome = await recordSpokenPracticeAnswer({ answer, attemptId, mistake, userId });

  if (outcome.status === "refused") {
    return { status: "notFound" };
  }

  const practice = await finishPracticeAnswer({
    attempt: outcome.status === "saved" ? outcome.saved : outcome.recorded.attempt,
    feedback,
    input,
    mistakeId: mistake.id,
    replayed: outcome.status === "saved",
  });

  return graded(practice, null);
}
