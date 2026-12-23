import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const provenanceSchema = z.object({
  generatedAt: z.union([z.string(), z.date().transform((date) => date.toISOString())]),
  model: z.string(),
  promptVersion: z.string(),
  runId: z.string(),
});

const whatsNewSchema = z.object({
  level: z.enum(["beginner", "intermediate", "advanced"]),
  offer: z.string(),
  skills: z.array(z.object({ description: z.string(), name: z.string() })),
  title: z.string(),
});

/** A release's notes compared with a course's lessons. */
export const releaseComparisonSchema = z.object({
  /** What the release changes in each lesson it touches. */
  changes: z.array(z.object({ lessonId: uuidSchema(), what: z.string() })),
  /** The lessons the comparison read and found the release leaves as they are. */
  keptLessonIds: z.array(uuidSchema()),
  /** The page the release notes came from, as compared. */
  page: z.object({ contentHash: z.string(), sourceId: uuidSchema() }),
  provenance: provenanceSchema,
  /** The release's name, for the notice's message when there's no offer. */
  release: z.string(),
  whatsNew: whatsNewSchema.nullable(),
});

export type WhatsNew = z.infer<typeof whatsNewSchema>;
export type ReleaseComparisonResult = z.input<typeof releaseComparisonSchema>;
