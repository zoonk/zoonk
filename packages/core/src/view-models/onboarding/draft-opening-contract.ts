import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** How the card's goal can start: on a written lesson, beside its whole setup, or after a wait. */
export const draftOpeningFields = {
  opening: z
    .object({
      lessonId: uuidSchema().meta({ description: "GET /v1/library/lessons/{lessonId}" }),
      minutes: z.int().positive().meta({ description: "How long the lesson takes" }),
      title: z.string(),
    })
    .nullable()
    .meta({
      description:
        "The goal's first lesson when it's already written, read with this response. `POST /goals` finds it again and saves it on the goal, so it can differ from this one or be gone (`openingLessonId` in its response). Null when the lesson has to be written, for an exam, for the learner's own material, for a card with several goals and once `goalId` is set",
    }),
  preparationMinutes: z
    .int()
    .positive()
    .nullable()
    .meta({
      description:
        "About how many minutes the goal's first lesson takes to be ready after the goal is created when none is written yet, from the measured median for its kind. Null for a card with several goals and once `goalId` is set",
    }),
  tailor: z
    .object({
      minutes: z
        .int()
        .nonnegative()
        .meta({ description: "About how long the questions and the test take together" }),
      questions: z
        .int()
        .nonnegative()
        .meta({ description: "Setup questions this goal has for this learner" }),
      testMinutes: z
        .int()
        .positive()
        .nullable()
        .meta({ description: "The level test's share of `minutes`; null when none is offered" }),
    })
    .nullable()
    .meta({
      description:
        "The goal's whole setup (`GET /goals/{goalId}/onboarding?tailor=true`), measured when `opening` is set; null otherwise",
    }),
};

export type DraftOpening = {
  [Field in keyof typeof draftOpeningFields]: z.infer<(typeof draftOpeningFields)[Field]>;
};
