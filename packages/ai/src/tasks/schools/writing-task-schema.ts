import { z } from "zod";

/** What a text can be read for. Each has its points for every age in `core/schools/writing`. */
export const WRITING_KINDS = ["story", "opinion", "report", "letter", "news", "poem"] as const;
export type WritingKind = (typeof WRITING_KINDS)[number];

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what it's read for comes before what's asked. */
const textSchema = z.union([
  /** One of the shelf's, whose words and author we already have, so no model ever quotes from memory. */
  z.object({ from: z.literal("shelf"), number: z.number().int() }),
  z.object({ from: z.literal("ours"), title: z.string(), text: z.string() }),
]);

export const writtenTaskSchema = z.object({
  /** Null for what none of them reads well, such as a play or a script. */
  kind: z.enum(WRITING_KINDS).nullable(),
  title: z.string(),
  request: z.string(),
  texts: z.array(textSchema),
});
/* oxlint-enable eslint/sort-keys */

/** Something for a class to write, with what it reads first. */
export type WrittenTask = z.infer<typeof writtenTaskSchema>;
export type TextToReadFirst = WrittenTask["texts"][number];
