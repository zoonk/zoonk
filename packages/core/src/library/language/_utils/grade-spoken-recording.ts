import "server-only";
import { type UsageDecision } from "../../../entitlements/contract";
import { runMetered } from "../../../entitlements/run-metered";
import { inLearnerScript } from "../../../language/reading-script/_utils/learner-script";
import { type GradedRecording, toGradedRecording } from "../../../spoken-takes/_utils/held-takes";
import { type GradeSpokenAnswerResult, type SpokenAnswerGrade } from "../spoken-answer-contract";
import {
  type SpokenAnswerMatch,
  type SpokenWordResult,
  hasMissedStart,
  pickWordsToExplain,
} from "../spoken-answer-match";
import { hearSpokenSentence } from "./hear-spoken-sentence";
import { type LineMeaning, saysTheMeaning } from "./judge-meaning";
import { loadPracticeWords } from "./practice-words";
import { type SpokenAudio } from "./spoken-audio";
import { SpokenTips } from "./spoken-tips";
import { type TakeClips } from "./take-clips";

export type RecordingRefusal = { refusal: Exclude<UsageDecision, { status: "allowed" }> };

/** From memory, a word that wasn't said was forgotten: its sound isn't what went wrong. */
function wordsToPracticeOf({
  fromMemory,
  match: { isCorrect, words },
}: {
  fromMemory: boolean;
  match: SpokenAnswerMatch;
}): SpokenWordResult[] {
  if (isCorrect) {
    return [];
  }

  return pickWordsToExplain(
    fromMemory ? words.filter((word) => word.status === "different") : words,
  );
}

export async function gradeSpokenRecording({
  audio,
  cacheExplanation = true,
  clips,
  fromMemory,
  micStartupMs,
  step,
  userId,
}: {
  audio: SpokenAudio;
  cacheExplanation?: boolean;
  clips: TakeClips;
  fromMemory?: LineMeaning;
  micStartupMs?: number;
  step: {
    id: string;
    learnerLanguage: string;
    lessonId?: string;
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
  const tips = new SpokenTips({ cache: cacheExplanation, step, userId });

  const heard = await runMetered({
    kind: "assist",
    run: () =>
      hearSpokenSentence({
        audio,
        clips,
        expected: step.targetText,
        fromMemory: fromMemory && {
          otherLines: fromMemory.otherLines,
          saysTheMeaning: (said) =>
            saysTheMeaning({ heard: said, meaning: fromMemory, step, userId }),
        },
        language: step.targetLanguage,
        learnerLanguage: step.learnerLanguage,
        onDoubt: (words) => tips.start(words),
        romanization: step.romanization,
        userId,
      }),
    subject: { lessonId: step.lessonId },
  });

  if (heard.status !== "ready") {
    return { refusal: heard };
  }

  const { match, transcript, transcriptRomanization } = heard.value;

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

  const picked = wordsToPracticeOf({ fromMemory: fromMemory !== undefined, match });

  const [wordsToPractice, explanation] = await Promise.all([
    loadPracticeWords({
      learnerLanguage: step.learnerLanguage,
      lessonId: step.lessonId,
      targetLanguage: step.targetLanguage,
      words: picked,
    }),
    tips.readWritten(picked),
  ]);

  return {
    grade: {
      explanation,
      isCorrect: match.isCorrect,
      score: match.score,
      transcript,
      transcriptRomanization: transcriptRomanization ?? null,
      words: match.words,
      wordsToPractice,
    },
    recording: toGradedRecording(audio),
    status: "graded",
  };
}

export function readSpokenGrade(
  result: GradeSpokenAnswerResult,
  { clips, language, userId }: { clips?: TakeClips; language: string | null; userId: string },
): Promise<GradeSpokenAnswerResult> {
  const grade = result.status === "graded" ? result.grade : null;

  const shown =
    grade?.disputeId && grade.disputeId === grade.attemptId && clips
      ? { ...result, grade: { ...grade, wordsToPractice: clips.forWords(grade.wordsToPractice) } }
      : result;

  return inLearnerScript(shown, { fresh: true, language, userId });
}
