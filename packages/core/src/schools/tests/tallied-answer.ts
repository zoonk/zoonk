import { type Work, type WorkAnswer } from "@zoonk/db";
import { z } from "zod";
import { TRUE_FALSE } from "../work/question-choices";
import { readSavedAnswer } from "../work/saved-answer";
import { type TalliedAnswer } from "./tally-test";

const pickedSchema = z.union([
  z.object({ isTrue: z.boolean() }).transform(({ isTrue }) => TRUE_FALSE.indexOf(isTrue)),
  z.object({ selectedIndex: z.int() }).transform(({ selectedIndex }) => selectedIndex),
]);

export function toTallied(enrollmentId: string, answer: WorkAnswer): TalliedAnswer {
  return {
    enrollmentId,
    picked: pickedSchema.safeParse(readSavedAnswer(answer.answer).given).data ?? null,
    points: answer.points,
    questionId: answer.questionKey,
    verdict: answer.verdict,
  };
}

/** What a student who ended a test left with no answer. Paper saves a blank as it's read, and a screen saves nothing. */
export function listBlanks({
  answers,
  versions,
  work,
}: {
  answers: readonly TalliedAnswer[];
  versions: Readonly<Record<string, readonly { questionId: string }[]>>;
  work: Pick<Work, "enrollmentId" | "state" | "variant"> | undefined;
}): TalliedAnswer[] {
  if (!work || work.state === "started") {
    return [];
  }

  const { enrollmentId, variant } = work;

  const said = new Set(
    answers.flatMap((one) => (one.enrollmentId === enrollmentId ? [one.questionId] : [])),
  );

  return (versions[variant ?? "A"] ?? []).flatMap(({ questionId }) =>
    said.has(questionId)
      ? []
      : [{ enrollmentId, picked: null, points: 0, questionId, verdict: "notAnAnswer" as const }],
  );
}
