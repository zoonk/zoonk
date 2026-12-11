import { studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { GoalKind } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { goalPreparationResponseSchema } from "./preparation";

const stillNeededAreaSchema = z.object({
  areaId: z.string(),
  left: z
    .array(z.object({ name: z.string(), skillId: uuidSchema() }))
    .meta({ description: "The area's skills still below their bar, in plan order" }),
  title: z.string(),
  total: z.number().int().min(0).meta({ description: "The area's skills in the goal" }),
});

const stillNeededSchema = z
  .object({
    areas: z.array(stillNeededAreaSchema),
    left: z.number().int().min(0),
    rule: z
      .enum(["examWeighted", "solid"])
      .meta({
        description:
          "`solid`: every skill must be Solid. `examWeighted`: skills with an exam weight of 4 or 5 must be Solid, the rest at least Learning",
      }),
  })
  .meta({
    description:
      "\"Still needed to reach your goal\": the goal's skills below their bar by area (chapter, or plan phase before chapters exist), with the plan's time for them. Areas already at the bar have nothing left",
  });

export const goalProgressResponseSchema = z
  .object({
    goal: z.object({
      displayName: z.string(),
      id: uuidSchema(),
      kind: z.enum(GoalKind),
      title: z.string(),
    }),
    mistakes: z.object({
      open: z.number().int().min(0).meta({ description: "Open entries in the mistakes notebook" }),
    }),
    preparation: goalPreparationResponseSchema
      .nullable()
      .meta({ description: "Null for a quick explanation: one answer, not a goal to prepare for" }),
    stillNeeded: stillNeededSchema,
  })
  .meta({ id: "GoalProgress" }) satisfies z.ZodType<PathProgressView>;

export const areaPracticeResponseSchema = z
  .object({
    block: studyBlockSchema,
    sessionId: uuidSchema().meta({
      description: "The goal's record of the learner's day, which the block was added to",
    }),
  })
  .meta({ id: "AreaPractice" });
