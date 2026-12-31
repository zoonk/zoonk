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
function linesPastZero(zeroing: readonly ZeroRule[]): number[] {
  return zeroing.flatMap(({ kinds, maxLines }) =>
    kinds?.includes("tooFewLines") && maxLines ? [maxLines + 1] : [],
  );
}

/** The highest minimum counts, and one past the maximum was misread. */
function toLength({
  max = null,
  minimums,
  unit,
}: {
  max?: number | null;
  minimums: readonly (number | null | undefined)[];
  unit: WritingLength["unit"];
}): WritingLength | null {
  const possible = minimums.flatMap((min) => (min && (max === null || min <= max) ? [min] : []));
  const min = possible.length > 0 ? Math.max(...possible) : null;

  return max === null && min === null ? null : { max, min, unit };
}

/** A saved task's length: in lines when the exam counts them, else in words. */
export function readWritingLength(saved: unknown): WritingLength | null {
  const { grading, lines, maxWords, minLines, minWords } = savedTaskSchema.parse(saved);
  const words = toLength({ max: maxWords, minimums: [minWords], unit: "words" });

  return words && !lines && !minLines
    ? words
    : toLength({
        max: lines,
        minimums: [minLines, ...linesPastZero(grading?.zeroing ?? [])],
        unit: "lines",
      });
}

/** Whether a prompt written earlier still tells the learner the length its task asks for now. */
export function hasSameLength({ prompt, task }: { prompt: unknown; task: unknown }): boolean {
  const [written, asked] = [readWritingLength(prompt), readWritingLength(task)];

  return (
    written?.unit === asked?.unit && written?.min === asked?.min && written?.max === asked?.max
  );
}
