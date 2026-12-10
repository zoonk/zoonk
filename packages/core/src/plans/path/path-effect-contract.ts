import { z } from "zod";

export const audienceMoveSchema = z.object({
  after: z.enum(["general", "practitioner"]),
  before: z.enum(["general", "practitioner"]),
  cause: z
    .enum(["background", "goDeeper", "hardLessons"])
    .optional()
    .meta({
      description:
        "What an offer to switch came from: what the learner said about their work (`background`), the first lessons going hard (`hardLessons`), or asking the tutor to go deeper on several screens (`goDeeper`); absent for the learner's own choice",
    }),
});

export type AudienceMove = z.infer<typeof audienceMoveSchema>;

export const pathEffectSchema = z
  .object({
    audience: audienceMoveSchema
      .optional()
      .meta({
        description:
          "For a switch of whom lessons are written for: practitioner lessons assume the learner works in the goal's field, general ones don't. The lessons ahead are written again for `after`; finished lessons stay done. The lesson counts are unknown until they're written, so they read zero",
      }),
    lessonsAdded: z.int().nonnegative(),
    lessonsRemoved: z.int().nonnegative(),
    topics: z.array(z.string()),
  })
  .meta({ id: "PathEffect" });

export type PathEffect = z.infer<typeof pathEffectSchema>;
