import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { onboardingGuideSchema } from "./onboarding-guide-contract";

export const draftOpeningFields = {
  guide: onboardingGuideSchema
    .nullable()
    .meta({
      description:
        "The goal's way to its plan as it reads before the goal is created (`POST /goals`), with how many optional questions it has and how long lesson 1 takes to be written. Null for a card with several goals and once `goalId` is set, when `GET /goals/{goalId}/onboarding` has it",
    }),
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
};

export type DraftOpening = {
  [Field in keyof typeof draftOpeningFields]: z.infer<(typeof draftOpeningFields)[Field]>;
};
