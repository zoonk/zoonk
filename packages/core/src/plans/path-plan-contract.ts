import { z } from "zod";
import { answerTimeZoneSchema } from "../learner/contract";
import {
  MAX_OPERATIONS,
  MAX_PART_NAME_LENGTH,
  contentOperationSchemas,
  extraOperationSchemas,
  retiredPracticeSchema,
} from "./plan-contract";

const examDateOperationSchema = z.strictObject({
  kind: z.literal("setTargetDate"),
  targetDate: z.iso.date().meta({ description: "The new date of the exam" }),
});

export const pathOperationSchema = z
  .discriminatedUnion("kind", [
    ...contentOperationSchemas,
    examDateOperationSchema,
    ...extraOperationSchemas,
  ])
  .meta({ id: "PathPlanOperationOutput" });

export type PathOperation =
  | z.infer<typeof pathOperationSchema>
  | z.infer<typeof retiredPracticeSchema>;

const pathLearnerOperationSchema = z
  .discriminatedUnion("kind", [
    ...contentOperationSchemas,
    retiredPracticeSchema,
    examDateOperationSchema,
  ])
  .meta({ id: "PathPlanOperation" });

export type PathLearnerOperation = z.infer<typeof pathLearnerOperationSchema>;

export const pathChangeInputSchema = z
  .strictObject({
    operations: z.array(pathLearnerOperationSchema).min(1).max(MAX_OPERATIONS),

    timeZone: answerTimeZoneSchema,
  })
  .refine(
    ({ operations }) =>
      operations.every(
        (operation) =>
          operation.kind !== "focusAreas" ||
          !operation.parts?.some(({ name }) => name.length > MAX_PART_NAME_LENGTH),
      ),
    {
      error: `A part name must be at most ${MAX_PART_NAME_LENGTH} characters`,
      path: ["operations"],
    },
  )
  .meta({ id: "PathPlanChangeInput" });
