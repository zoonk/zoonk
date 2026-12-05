import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const studySessionSummaryVisitInputSchema = z
  .object({
    kind: z
      .enum(["finished", "stopped"])
      .optional()
      .meta({
        description:
          "The summary being visited. When omitted, the server uses the session's current state.",
      }),
    visitId: uuidSchema().meta({
      description: "A unique visit ID, reused on retries of that visit",
    }),
  })
  .strict()
  .meta({ id: "StudySessionSummaryVisitInput" });

export type StudySessionSummaryVisitInput = z.infer<typeof studySessionSummaryVisitInputSchema>;

export const studySessionSummaryVisitSchema = z
  .object({
    first: z
      .boolean()
      .meta({ description: "This visit is the first for this stop or for the finished local day" }),
  })
  .strict()
  .meta({ id: "StudySessionSummaryVisit" });
