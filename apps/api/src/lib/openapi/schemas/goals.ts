import { USAGE_PERIODS } from "@zoonk/core/entitlements/contract";
import { pathGoalSchema } from "@zoonk/core/goals/goal-view-schema";
import { onboardingMissionsSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { onboardingFirstLessonSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export { pathGoalCreateInputSchema as goalCreateRequestSchema } from "@zoonk/core/goals/goal-path-contract";
export const goalResponseSchema = pathGoalSchema;

export const goalListResponseSchema = z
  .object({
    activeGoalId: uuidSchema().nullable(),
    goals: z
      .array(goalResponseSchema)
      .meta({ description: "The main goal first, then the rest oldest first" }),
  })
  .meta({ id: "GoalList" });

const allowanceLimitSchema = z
  .object({
    availableAt: z.iso
      .datetime()
      .nullable()
      .optional()
      .meta({
        description:
          "The earliest instant the refused request can be admitted against all its recorded caps, assuming no intervening use. Set when a rolling cap is full, including when a longer daily cap determines the reported period. Calls need positive time and money capacity and then run whole. Includes a currently blocking UTC-day reset. Null when waiting alone cannot admit the request; omitted when only daily or lifetime limits apply.",
      }),
    limit: z.int(),
    period: z.enum(USAGE_PERIODS),
    resource: z
      .string()
      .meta({
        description:
          "What is limited; chapterLessons is the new-lesson size of a chapter request, lessonPreparation is automatic work capacity",
      }),
    tier: z.enum(["free", "guest", "plus"]),
  })
  .meta({ id: "AllowanceLimit" });

export const goalCreateResponseSchema = z
  .object({
    firstLesson: onboardingFirstLessonSchema
      .nullable()
      .meta({
        description:
          "The main goal's first lesson as just saved on it: `ready` when the Library had it written. Null when it still has to be picked, which the goal's run does",
      }),
    generations: z
      .array(
        z.object({
          generationId: z.string(),
          goalId: uuidSchema(),
          kind: z
            .enum(["curriculum", "explanation"])
            .meta({
              description:
                "curriculum: skill graph, plan and outlines for learn, exam and language goals; explanation: the quick explanation of an explain question",
            }),
        }),
      )
      .meta({
        description:
          "The run writing each `explain` goal's explanation: stream GET /generations/{generationId}/events for live progress. A goal with a plan isn't here: its run starts after this response, and `generationId` at GET /goals/{goalId}/onboarding names it once it has",
      }),
    goals: z.array(goalResponseSchema),
    onboardingMissions: onboardingMissionsSchema.nullable(),
    refused: z
      .array(
        z.object({
          index: z.int().min(0).meta({ description: "The refused goal's place in the request" }),
          limit: allowanceLimitSchema.nullable(),
          retryAfterSeconds: z.int().nullable(),
        }),
      )
      .meta({ description: "Goals the learner's plan didn't allow; the others were created" }),
  })
  .meta({ id: "GoalCreateResponse" });

export const replacementGoalResponseSchema = z.object({
  generations: goalCreateResponseSchema.shape.generations.meta({
    description:
      "What is being written for the goal: stream GET /generations/{generationId}/events for live progress",
  }),
  goal: goalResponseSchema,
  research: z
    .array(z.object({ goalId: uuidSchema(), researchId: z.string() }))
    .meta({
      description: "Research started for exam and learn goals: poll GET /research/{researchId}",
    }),
});

export const goalStartResponseSchema = z
  .object({
    goal: goalResponseSchema,
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .meta({
        description:
          "The learner's onboarding missions after the start; a new goal can finish one, named in `finished`",
      }),
  })
  .meta({ id: "GoalStart" });

export const goalUpdateResponseSchema = z
  .object({ goal: goalResponseSchema })
  .meta({ id: "GoalUpdateResponse" });
