import { z } from "zod";
import {
  MAX_OPERATIONS,
  contentOperationSchemas,
  extraOperationSchemas,
  planChangeInputSchema,
} from "./plan-contract";

const examDateOperationSchema = z.strictObject({
  kind: z.literal("setTargetDate"),
  targetDate: z.iso.date().meta({ description: "The new date of the exam" }),
});

const pathLearnerOperationSchema = z
  .discriminatedUnion("kind", [...contentOperationSchemas, examDateOperationSchema])
  .meta({ id: "PathPlanOperation" });

export const pathOperationSchema = z
  .discriminatedUnion("kind", [
    ...contentOperationSchemas,
    examDateOperationSchema,
    ...extraOperationSchemas,
  ])
  .meta({ id: "PathPlanOperationOutput" });

export const pathChangeInputSchema = planChangeInputSchema
  .safeExtend({ operations: z.array(pathLearnerOperationSchema).min(1).max(MAX_OPERATIONS) })
  .meta({ id: "PathPlanChangeInput" });

export type PathChangeInput = z.infer<typeof pathChangeInputSchema>;
