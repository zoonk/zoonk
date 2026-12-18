import { type SayingSource } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonOrderView, lessonOrderSchema } from "../lens/lens-contract";

export const MAX_SAYING_LENGTH = 300;

export const sayingTextSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_SAYING_LENGTH)
  .meta({ description: "The learner's own sentence about how they learn, kept as written" });

export const sayingInputSchema = z
  .object({
    goalId: uuidSchema()
      .nullable()
      .default(null)
      .meta({ description: "The one goal it applies to; null applies it to every goal" }),
    text: sayingTextSchema,
  })
  .strict()
  .meta({ id: "LearnerSayingInput" });

export type SayingInput = z.input<typeof sayingInputSchema>;

export const sayingEditSchema = z
  .object({ text: sayingTextSchema })
  .strict()
  .meta({ id: "LearnerSayingEdit" });

export const lessonOrderInputSchema = z
  .object({ order: lessonOrderSchema })
  .strict()
  .meta({ id: "LessonOrderInput" });

export type SayingView = {
  createdAt: string;
  goalId: string | null;
  id: string;
  source: SayingSource;
  text: string;
};

export type HowYouLearnView = {
  /** The active goal's lesson order; null without an active goal. */
  order: (LessonOrderView & { goalId: string; goalTitle: string; followsStudy: boolean }) | null;
  sayings: SayingView[];
};

export type SayingWriteResult<T> =
  | { status: "notFound" | "unauthorized" }
  | ({ status: "saved" } & T);
