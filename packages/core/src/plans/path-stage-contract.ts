import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const countSchema = z.int().nonnegative();

const closerStateSchema = z
  .enum(["todo", "done", "skipped"])
  .meta({
    description:
      "`done`: the fight is won, or the call or the set to play finished. `skipped`: the learner passed it over or lost the fight, and it can still be played",
  });

const closerFields = {
  kind: z
    .enum(["trickster", "call", "practice"])
    .meta({
      description:
        "`trickster`: the Trickster's fight. `call`: a language goal's call, for a learner with Plus. `practice`: an instrument's set to play",
    }),
  planItemId: uuidSchema()
    .nullable()
    .meta({ description: "Opens a fight's or a call's intro; null until the plan is saved" }),
  state: closerStateSchema,
  stopKey: z.string().min(1).meta({ description: "Starts or skips it" }),
};

export const pathCloserSchema = z.object(closerFields).meta({ id: "PathCloser" });

const pathStageEndSchema = z.object(closerFields).meta({ id: "PathStageEnd" });

export const pathStageSchema = z
  .object({
    end: pathStageEndSchema
      .nullable()
      .meta({
        description:
          "The fight or the call that follows it, or an instrument's set to play. Null for most stages, and when a test found all it covers known",
      }),
    lessonsDone: countSchema.meta({ description: "Lessons studied or known" }),
    lessonsTotal: countSchema.meta({ description: "Without the skipped ones" }),
    number: z
      .int()
      .positive()
      .meta({ description: "Its place among the plan's stages that hold a lesson, from 1" }),
  })
  .meta({ id: "PathStage" });

export type PathCloser = z.infer<typeof pathCloserSchema>;
export type PathStage = z.infer<typeof pathStageSchema>;
export type PathStageEnd = z.infer<typeof pathStageEndSchema>;
