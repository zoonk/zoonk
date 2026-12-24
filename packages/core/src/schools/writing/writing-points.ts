import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/**
 * From "not there yet" to "it does it", and always the teacher's: nothing suggests one. Never a mark, which is
 * on another page.
 */
export const TOP_LEVEL = 4;

const MOST_REASON = 300;

/** Where a passage is in the text, in UTF-16 units, so nothing here repeats the student's words. */
export const spanSchema = z
  .strictObject({ end: z.int().positive(), start: z.int().nonnegative() })
  .refine(({ end, start }) => start < end, "A passage has at least one character")
  .meta({ id: "TextSpan" });

export type Span = z.infer<typeof spanSchema>;

export const levelSchema = z.int().min(1).max(TOP_LEVEL);

export const decidedPointSchema = z
  .strictObject({
    /** The rubric row's. */
    id: uuidSchema(),
    /** Null when the teacher only wrote about it. */
    level: levelSchema.nullable(),
    reason: z.string().trim().max(MOST_REASON),
    span: spanSchema.nullable(),
  })
  .meta({ id: "DecidedPoint" });

export type DecidedPoint = z.infer<typeof decidedPointSchema>;
