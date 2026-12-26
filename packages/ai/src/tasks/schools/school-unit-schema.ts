import { z } from "zod";

const texts = z.array(z.string());

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the text asks is taken apart before anything is planned to teach it. */
const partSchema = z.object({
  asks: z.string(),
  /** The words of `asks` that are only the official text's own example. */
  example: z.string().nullable(),
  /** From 1, in the order of `lessons`. */
  lesson: z.number().int().nullable(),
  inClass: z.boolean(),
});

const itemSchema = z.object({ code: z.string(), parts: z.array(partSchema), skills: texts });

const lessonSchema = z.object({
  title: z.string(),
  description: z.string(),
  canDo: z.string(),
  skills: texts,
  minutes: z.number().int(),
});

const sourceSchema = z.object({
  publisher: z.string(),
  name: z.string(),
  officialDomains: texts,
  queries: texts,
  terms: texts,
  codes: texts,
});

export const schoolUnitSchema = z.object({
  items: z.array(itemSchema),
  title: z.string(),
  description: z.string(),
  lessons: z.array(lessonSchema),
  sources: z.array(sourceSchema),
});
/* oxlint-enable eslint/sort-keys */

/** One unit of a school subject: its lessons, and where each piece of the official text is taught. */
export type SchoolUnit = z.infer<typeof schoolUnitSchema>;
export type SchoolUnitItem = z.infer<typeof itemSchema>;
