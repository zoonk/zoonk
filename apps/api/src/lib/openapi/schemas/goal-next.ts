import { z } from "zod";

export const stopWritingSchema = z
  .object({
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run writing it: stream GET /generations/{generationId}/events. Null when it was written meanwhile, and for a mock, whose run is `GET /goals/{goalId}/mock-writing`",
      }),
    kind: z
      .enum(["essay", "lesson", "mock", "questions"])
      .meta({
        description: "What the stop needs written, which decides the steps its run reports",
      }),
    status: z.literal("preparing"),
  })
  .meta({ id: "GoalStopWriting" });

export const goalNextPreparationSchema = z
  .object({
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run outlining and writing them, whose stream ends with it. Null for a guest, who follows `GET /goals/{goalId}/next` instead",
      }),
    status: z.literal("preparing"),
  })
  .meta({ id: "GoalNextPreparation" });
