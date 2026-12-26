import "server-only";
import { type Work } from "@zoonk/db";
import { z } from "zod";
import { type RubricRow } from "../work/assignment-content";
import { readWorkText } from "../work/hand-in-task";
import { readWorkDecision } from "../work/work-decision";
import { readFirstRead } from "./first-read";
import { readPastes } from "./text-place";
import { decidedPointSchema } from "./writing-points";

/** One text as its teacher reads it: what was suggested to say, with no level, or what they already decided. */
export const writingToCheckSchema = z.object({
  /** Earlier versions, the first one first, each with what the teacher wrote about it. */
  earlier: z.array(z.object({ id: z.string(), reply: z.string(), text: z.string() })),
  /** `none` when nobody read it first. `unsure` when it's better read with nothing suggested. */
  firstRead: z.enum(["none", "ready", "unsure"]),
  /** The words suggested for the student, or the ones already sent. */
  note: z.string(),
  pastedAt: z.array(z.iso.datetime()),
  /** One for each row of the rubric, in its order. */
  points: z.array(decidedPointSchema),
});

export type WritingToCheck = z.output<typeof writingToCheckSchema>;

export function toWritingToCheck({
  rubric,
  tries,
  work,
}: {
  rubric: readonly RubricRow[];
  /** Every try of the same student at it. */
  tries: readonly Work[];
  work: Work;
}): WritingToCheck {
  const first = readFirstRead(work);
  const decision = readWorkDecision(work);
  const suggested = first?.isSure ? first : null;

  return {
    earlier: tries
      .filter((one) => one.try < work.try)
      .toSorted((a, b) => a.try - b.try)
      .map((one) => ({ id: one.id, reply: one.reply ?? "", text: readWorkText(one) })),
    firstRead: first ? ((["unsure", "ready"] as const)[Number(first.isSure)] ?? "none") : "none",
    note: decision ? (work.reply ?? "") : (suggested?.note ?? ""),
    pastedAt: readPastes(work),
    points: rubric.map(
      ({ id }) =>
        decision?.points?.find((point) => point.id === id) ?? {
          id,
          level: null,
          reason: "",
          span: null,
          ...suggested?.points.find((point) => point.id === id),
        },
    ),
  };
}
