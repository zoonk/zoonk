import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { settleWithin } from "@zoonk/utils/timeout";
import { runMetered } from "../../entitlements/run-metered";
import { type ActivityReadings } from "../../library/activities/activity-schemas";
import { type ActivityContentFor } from "../../library/activities/activity-templates";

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
    keyPoints: criteria.map(({ observed }) => observed),
    language,
    question: [situation, ...originals, content.prompt].join("\n"),
    sampleAnswer: parts.map(({ label, sample }) => `${label}: ${sample}`).join("\n"),
  });

  const points = data.keyPoints;

  if (!points) {
    return null;
  }

  return {
    observation: criteria.find((_, index) => points[index]?.met)?.observed ?? null,
    suggestion: criteria.find((_, index) => !points[index]?.met)?.suggestion ?? stretch,
  };
}

export async function writingFeedback(input: Input) {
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
