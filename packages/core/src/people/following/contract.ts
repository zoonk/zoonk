import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { personSummarySchema, skillShape } from "../public/contract";

const personNewsSchema = z
  .object({
    addedAt: z.iso.datetime(),
    courseLevel: skillShape.courseLevel,
    id: uuidSchema().meta({ description: "The project, the job or the skill" }),
    kind: z
      .enum(["project", "role", "test"])
      .meta({ description: "Something they made, a job they started, or a test they passed" }),
    level: skillShape.level,
    targetLanguage: z
      .string()
      .nullable()
      .meta({ description: "A test's language, which names it" }),
    title: z.string().nullable().meta({ description: "Null for a language's test" }),
  })
  .meta({ id: "PersonNews" });

export type PersonNews = z.infer<typeof personNewsSchema>;

export const followedPersonSchema = personSummarySchema
  .extend({
    isNew: z
      .boolean()
      .meta({
        description: "`news` came after the person followed them, and they haven't opened it",
      }),
    news: personNewsSchema.nullable().meta({ description: "The newest thing on their page" }),
  })
  .meta({ id: "FollowedPerson" });

export type FollowedPerson = z.infer<typeof followedPersonSchema>;
