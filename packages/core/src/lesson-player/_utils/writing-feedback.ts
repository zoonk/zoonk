import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { settleWithin } from "@zoonk/utils/timeout";
import { runMetered } from "../../entitlements/run-metered";
import { type ActivityReadings } from "../../library/activities/activity-readings";
import { type ActivityContentFor } from "../../library/activities/activity-templates";
import { findTaught } from "../../library/activities/find-taught";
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
  row: Parameters<typeof findTaught>[0];
  userId: string;
};

async function assess({ content, language, readings, row, userId }: Input) {
  if (content.check.kind !== "explore") {
    return null;
  }

  const { giveWritingFeedback } = await import("@zoonk/ai/tasks/grading/writing-feedback");
  const { parts, situation } = content.fields;
  const taught = await findTaught(row);

  const { data } = await giveWritingFeedback({
    analytics: { contentScope: "personal", distinctId: userId },
    language,
    lesson: [...taught, content.check.explanation],
    parts: parts.map(({ label, original, sample }, index) => ({
      label,
      original,
      sample,
      text: readings.parts[index]?.text ?? "",
    })),
    prompt: content.prompt,
    situation,
  });

  return data;
}

async function writingFeedback(input: Input) {
  const { data, error } = await safeAsync(() =>
    runMetered({
      // A call still running past the wait keeps its claim: only a confirmed empty answer returns it.
      hasResult: (outcome) => outcome.status === "timedOut" || outcome.value !== null,
      kind: "assist",
      requestId: getHashedUuid(`short-writing:${input.attemptId}`),
      run: () => settleWithin({ ms: FEEDBACK_TIMEOUT_MS, request: () => assess(input) }),
    }),
  );

  if (error) {
    logWarning("Couldn't give feedback on a short writing practice.", error);
    return null;
  }

  return data.status === "ready" && data.value.status === "settled" ? data.value.value : null;
}

export function writingGrade({
  step,
  verdict,
  completed,
  ...input
}: Pick<Input, "attemptId" | "language" | "row" | "userId"> & {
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
  return feedback &&
    (verdict.readings?.kind === "shortWriting" || verdict.readings?.kind === "speak")
    ? { ...verdict, readings: { ...verdict.readings, feedback } }
    : verdict;
}
