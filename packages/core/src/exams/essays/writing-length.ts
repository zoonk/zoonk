import { z } from "zod";

const limit = z.int().positive().nullable();

export const writingLengthSchema = z
  .object({
    max: limit,
    min: limit.describe("The fewest the exam asks for, or the fewest it doesn't give a zero"),
    unit: z.enum(["lines", "words"]),
  })
  .nullable()
  .describe("How long the exam asks the answer to be; null when it doesn't say")
  .meta({ id: "WritingLength" });

export type WritingLength = NonNullable<z.infer<typeof writingLengthSchema>>;

const savedLimit = z.int().positive().nullish();

/** What the notice states beside `lines`, its most lines; nullish, since older tasks lack them. */
export const writingLimits = { maxWords: savedLimit, minLines: savedLimit, minWords: savedLimit };

const zeroRuleSchema = z.object({
  kinds: z.array(z.string()).optional(),
  maxLines: z.number().nullish(),
});

const savedTaskSchema = z.object({
  ...writingLimits,
  grading: z.object({ zeroing: z.array(zeroRuleSchema) }).optional(),
  lines: savedLimit,
});

type ZeroRule = z.infer<typeof zeroRuleSchema>;

/** "Up to 7 lines earns zero" asks for 8. */
function fewestLinesMarked(zeroing: readonly ZeroRule[]): number | null {
  const zeroed = zeroing.flatMap(({ kinds, maxLines }) =>
    kinds?.includes("tooFewLines") && maxLines ? [maxLines] : [],
  );

  return zeroed.length > 0 ? Math.max(...zeroed) + 1 : null;
}

function toLength({ max, min, unit }: WritingLength): WritingLength | null {
  const isMisread = max !== null && min !== null && min > max;
  const length = { max, min: isMisread ? null : min, unit };

  return length.max === null && length.min === null ? null : length;
}

/** A saved task's length: in lines when the exam counts them, else in words. */
export function readWritingLength(saved: unknown): WritingLength | null {
  const { grading, lines, maxWords, minLines, minWords } = savedTaskSchema.parse(saved);
  const words = toLength({ max: maxWords ?? null, min: minWords ?? null, unit: "words" });

  return words && !lines && !minLines
    ? words
    : toLength({
        max: lines ?? null,
        min: minLines ?? fewestLinesMarked(grading?.zeroing ?? []),
        unit: "lines",
      });
}
