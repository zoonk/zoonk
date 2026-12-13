import "server-only";
import { type UsageDecision } from "../../../entitlements/contract";
import { runMetered } from "../../../entitlements/run-metered";
import { inLearnerScript } from "../../../language/reading-script/_utils/learner-script";
import { type GradedRecording, toGradedRecording } from "../../../spoken-takes/_utils/held-takes";
import { type GradeSpokenAnswerResult, type SpokenAnswerGrade } from "../spoken-answer-contract";
import { hasMissedStart, pickWordsToExplain } from "../spoken-answer-match";
import { type SpokenAudio, hearSpokenSentence } from "./hear-spoken-sentence";
import { loadPracticeWords } from "./practice-words";
import { getSpokenAnswerExplanation } from "./spoken-answer-explanation";

export type RecordingRefusal = { refusal: Exclude<UsageDecision, { status: "allowed" }> };

export async function gradeSpokenRecording({
  audio,
  cacheExplanation = true,
  micStartupMs,
  step,
  userId,
}: {
  audio: SpokenAudio;
  cacheExplanation?: boolean;
  micStartupMs?: number;
  step: {
    id: string;
    learnerLanguage: string;
    romanization?: string | null;
    storedContent: unknown;
    targetLanguage: string;
    targetText: string;
  };
  userId: string;
}): Promise<
  | {
      grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">;
      recording: GradedRecording;
      status: "graded";
    }
  | Extract<GradeSpokenAnswerResult, { status: "missedStart" | "noSpeech" }>
  | RecordingRefusal
> {
  const heard = await runMetered({
    kind: "assist",
    run: () =>
      hearSpokenSentence({
        audio,
        expected: step.targetText,
        language: step.targetLanguage,
        learnerLanguage: step.learnerLanguage,
        romanization: step.romanization,
        userId,
      }),
  });

  if (heard.status !== "ready") {
    return { refusal: heard };
  }

  const { match, transcript } = heard.value;

  const missedStart =
    !match.isCorrect &&
    hasMissedStart({
      expected: step.targetText,
      heard: transcript,
      language: step.targetLanguage,
      micStartupMs,
    });

  if (missedStart) {
    return { status: "missedStart" };
  }

  if (!match.normalizedHeard) {
    return { status: "noSpeech" };
  }

  const wordsToPractice = await loadPracticeWords({
    learnerLanguage: step.learnerLanguage,
    targetLanguage: step.targetLanguage,
    words: match.isCorrect ? [] : pickWordsToExplain(match.words),
  });

  const explanation = match.isCorrect
    ? null
    : await getSpokenAnswerExplanation({
        cache: cacheExplanation,
        heard: transcript,
        normalizedHeard: match.normalizedHeard,
        step,
        userId,
        words: wordsToPractice,
      });

  return {
    grade: {
      explanation,
      isCorrect: match.isCorrect,
      score: match.score,
      transcript,
      words: match.words,
      wordsToPractice,
    },
    recording: toGradedRecording(audio),
    status: "graded",
  };
}

export function readSpokenGrade(
  result: GradeSpokenAnswerResult,
  { language, userId }: { language: string | null; userId: string },
): Promise<GradeSpokenAnswerResult> {
  return inLearnerScript(result, {
    fresh: true,
    language,
    learnerText: ["heard", "transcript"],
    userId,
  });
}
