import { z } from "zod";

export const audienceMoveSchema = z.object({
  after: z.enum(["general", "practitioner"]),
  before: z.enum(["general", "practitioner"]),
});

const chaptersMovedSchema = z
  .object({
    next: z
      .array(z.string())
      .meta({
        description:
          "The chapters that now come next, in order; empty when the one that was next still is",
      }),
    out: z.array(z.string()).meta({ description: "The chapters that leave the plan" }),
    waiting: z
      .array(z.string())
      .meta({
        description:
          "The chapters that come later than they did: the one that was next, and those put off",
      }),
  })
  .meta({ id: "PathChaptersMoved" });

export type ChaptersMoved = z.infer<typeof chaptersMovedSchema>;

export const pathEffectSchema = z
  .object({
    audience: audienceMoveSchema
      .optional()
      .meta({
        description:
          "For a switch of whom lessons are written for: practitioner lessons assume the learner works in the goal's field, general ones don't. The lessons ahead are written again for `after`; finished lessons stay done. The lesson counts are unknown until they're written, so they read zero",
      }),
    chapters: chaptersMovedSchema
      .optional()
      .meta({
        description:
          "For a change of the chapters' order: their titles. It can move no lesson in or out, so the lesson counts read zero",
      }),
    lessonsAdded: z.int().nonnegative(),
    lessonsRemoved: z.int().nonnegative(),
    topics: z.array(z.string()),
  })
  .meta({ id: "PathEffect" });

export type PathEffect = z.infer<typeof pathEffectSchema>;
