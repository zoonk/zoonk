import { lessonOrderSchema } from "@zoonk/core/profile/lens/lens-contract";
import { PreferenceSetBy, SayingSource } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const sayingSchema = z
  .object({
    createdAt: z.iso.datetime(),
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "The one goal it applies to; null when it applies to every goal" }),
    id: uuidSchema(),
    source: z
      .enum(SayingSource)
      .meta({
        description: "Where the learner wrote it: onboarding, settings, the buddy or a call",
      }),
    text: z.string().meta({ description: "The learner's own sentence, as they wrote it" }),
  })
  .meta({ id: "LearnerSaying" });

export const sayingResponseSchema = z
  .object({ saying: sayingSchema })
  .meta({ id: "SayingResponse" });

const lessonOrderFields = {
  setBy: z
    .enum(PreferenceSetBy)
    .nullable()
    .meta({
      description:
        "learner when the learner picked it or wrote a saying that asks for it; app when the app changed it from how they study; null while it's the default",
    }),
  value: lessonOrderSchema,
};

export const howYouLearnResponseSchema = z
  .object({
    order: z
      .object({
        ...lessonOrderFields,
        followsStudy: z
          .boolean()
          .meta({
            description:
              "True while the app may still change the order from how the learner studies: memory is on and the learner hasn't picked one",
          }),
        goalId: uuidSchema().meta({ description: "The active goal the order belongs to" }),
        goalTitle: z.string().meta({ description: "The active goal's display name" }),
      })
      .nullable()
      .meta({ description: "The active goal's lesson order; null without an active goal" }),
    sayings: z
      .array(sayingSchema)
      .meta({ description: "The learner's current sayings, oldest first" }),
  })
  .meta({ id: "HowYouLearn" });

export const lessonOrderResponseSchema = z
  .object({
    ...lessonOrderFields,
    goalId: uuidSchema()
      .nullable()
      .meta({ description: "The active goal; null for a guest or a learner without a goal" }),
    noticeOwed: z
      .boolean()
      .meta({
        description:
          "True after the app changed the order, until the learner finishes a lesson the order moves",
      }),
  })
  .meta({ id: "PlayerLessonOrder" });

export const lessonOrderSavedSchema = z
  .object({ order: lessonOrderSchema })
  .meta({ id: "LessonOrderSaved" });
