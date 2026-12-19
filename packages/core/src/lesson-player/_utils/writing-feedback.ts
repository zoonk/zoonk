import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { settleWithin } from "@zoonk/utils/timeout";
import { runMetered } from "../../entitlements/run-metered";
import { type ActivityReadings } from "../../library/activities/activity-readings";
import { type ActivityContentFor } from "../../library/activities/activity-templates";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { type PracticeAnswer } from "./practice-answers";

const FEEDBACK_TIMEOUT_MS = 12_000;

type Writing = Extract<ActivityReadings, { kind: "shortWriting" }>;

type Input = {
  attemptId: string;
  content: ActivityContentFor<"shortWriting">;
  language: string;
  readings: Writing;
  userId: string;
};

async function assess({ content, language, readings, userId }: Input) {
  const { gradeTypedAnswer } = await import("@zoonk/ai/tasks/grading/grade-typed-answer");
  const { criteria, parts, situation, stretch } = content.fields;

  const originals = parts.flatMap(({ label, original }) =>
    original ? [`${label}: ${original}`] : [],
  );

  const { data } = await gradeTypedAnswer({
    analytics: { contentScope: "personal", distinctId: userId },
    answer: parts.map(({ label }, index) => `${label}: ${readings.parts[index]?.text}`).join("\n"),
    keyPoints: [
      ...criteria.map(({ observed }) => observed),
      `The learner has already done what this suggestion asks in their answer: ${stretch}`,
    ],
    language,
    question: [situation, ...originals, content.prompt].join("\n"),
    sampleAnswer: parts.map(({ label, sample }) => `${label}: ${sample}`).join("\n"),
  });

  const points = data.keyPoints;

  if (!points) {
    return null;
  }

  const [observation, ...alsoMet] = criteria.flatMap(({ observed }, index) =>
    points[index]?.met ? [observed] : [],
  );

  const missing = criteria.find((_, index) => !points[index]?.met);
  const alreadyTried = points[criteria.length]?.met;

  return {
    observation: observation ?? null,
    suggestion: missing?.suggestion ?? (alreadyTried ? alsoMet.join(" ") : stretch),
  };
}

async function writingFeedback(input: Input) {
  const { data, error } = await safeAsync(() =>
    runMetered({
      hasResult: (feedback) => feedback !== null,
      kind: "assist",
      requestId: getHashedUuid(`short-writing:${input.attemptId}`),
      run: async () => {
        const outcome = await settleWithin({
          ms: FEEDBACK_TIMEOUT_MS,
          request: () => assess(input),
        });

        return outcome.status === "settled" ? outcome.value : null;
      },
    }),
  );

  if (error) {
    logWarning("Couldn't give feedback on a short writing practice.", error);
    return null;
  }

  return data.status === "ready" ? data.value : null;
}

export function writingGrade({
  step,
  verdict,
  completed,
  ...input
}: Pick<Input, "attemptId" | "language" | "userId"> & {
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict | null;
  completed?: PracticeAnswer;
}) {
  if (
    verdict?.readings?.kind !== "shortWriting" ||
    step.kind !== "activity" ||
    step.content.template !== "shortWriting"
  ) {
    return null;
  }

  const { content } = step;
  const { readings } = verdict;

  return async () => {
    const feedback = completed
      ? completed.writingFeedback
      : await writingFeedback({ ...input, content, readings });

    return withWritingFeedback(verdict, feedback);
  };
}

export function withWritingFeedback(
  verdict: LessonAnswerVerdict,
  feedback: Writing["feedback"] | null,
) {
  return feedback && verdict.readings?.kind === "shortWriting"
    ? { ...verdict, readings: { ...verdict.readings, feedback } }
    : verdict;
}
