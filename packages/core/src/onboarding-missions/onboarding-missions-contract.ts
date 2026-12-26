import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ONBOARDING_MISSION_KEYS, ONBOARDING_SKIP_KEYS, ONBOARDING_STEP_KEYS } from "./catalog";

const idSchema = uuidSchema();
const countSchema = z.int().nonnegative();

const ONBOARDING_STATES = ["open", "done", "skipped"] as const;
const STEP_BLOCKERS = ["account", "goal", "notYet"] as const;
const NEW_GOAL_KINDS = ["explain", "learn", "language", "exam"] as const;

export type OnboardingState = (typeof ONBOARDING_STATES)[number];
export type StepBlocker = (typeof STEP_BLOCKERS)[number];

const missionKeySchema = z.enum(ONBOARDING_MISSION_KEYS);
const stepKeySchema = z.enum(ONBOARDING_STEP_KEYS);

const goalTarget = <Kind extends string>(kind: Kind) =>
  z.object({ goalId: idSchema, kind: z.literal(kind) });

const plainTarget = <Kind extends string>(kind: Kind) => z.object({ kind: z.literal(kind) });

const stepOpensSchema = z
  .discriminatedUnion("kind", [
    goalTarget("stop").extend({
      stopKey: z
        .string()
        .min(1)
        .meta({
          description: "The stop on the goal's path, as GET /v1/goals/{goalId}/next names it",
        }),
    }),
    goalTarget("setup").meta({
      description: "The goal's own questions: GET /v1/goals/{goalId}/onboarding?tailor=true",
    }),
    plainTarget("aboutYou").meta({
      description: "The About-you questions at GET /v1/me/profile-questions",
    }),
    goalTarget("plan"),
    goalTarget("goal").meta({ description: "The goal's path, whose next stop does the step" }),
    plainTarget("buddy"),
    z
      .object({ goalKind: z.enum(NEW_GOAL_KINDS), kind: z.literal("newGoal") })
      .meta({ description: "A new goal of `goalKind`, started from the goal box" }),
    plainTarget("mindMaps"),
    goalTarget("upload"),
    plainTarget("mistakes"),
    goalTarget("placement"),
    goalTarget("chapterTest"),
    goalTarget("pronunciation"),
    goalTarget("levelTest"),
    goalTarget("examFocus"),
    goalTarget("mockChooser"),
  ])
  .meta({
    description:
      "Where the learner can do the step, with ids they own. Opening it is the learner's action; the write it leads to checks again whether the step can be done",
    id: "OnboardingStepOpens",
  });

export type StepOpens = z.infer<typeof stepOpensSchema>;

const stepSchema = z
  .object({
    blockedBy: z
      .enum(STEP_BLOCKERS)
      .optional()
      .meta({
        description:
          "Why an open step can't be done now: `account` needs an account (a guest has one goal and no buddy or calls), `goal` needs a goal of the kind the step uses, `notYet` needs something their path or plan doesn't have yet. Absent when it can be done or isn't open",
      }),
    key: stepKeySchema,
    opens: stepOpensSchema
      .optional()
      .meta({ description: "Set only on an open step that isn't blocked" }),
    state: z
      .enum(ONBOARDING_STATES)
      .meta({
        description:
          "`done` once the learner did it, which never changes back; `skipped` when they skipped it or its mission",
      }),
  })
  .meta({ id: "OnboardingStep" });

const missionSchema = z
  .object({
    done: countSchema.meta({ description: "Steps done" }),
    key: missionKeySchema,
    state: z
      .enum(ONBOARDING_STATES)
      .meta({
        description:
          "`done` once every step is done, `skipped` once every step is done or skipped with at least one skipped, `open` otherwise",
      }),
    steps: z
      .array(stepSchema)
      .meta({
        description:
          "In order. A step that doesn't exist for the learner is left out, such as an essay for an exam with no writing",
      }),
    total: countSchema.meta({ description: "Steps the mission has for the learner" }),
  })
  .meta({ id: "OnboardingMission" });

export const onboardingMissionsSchema = z
  .object({
    finished: z
      .array(missionKeySchema)
      .meta({
        description:
          "Missions this request's write finished. Empty on reads, on retries and on every other request, so a mission is reported finished once",
      }),
    missions: z.array(missionSchema).meta({ description: "Every mission, in order" }),
    next: z
      .object({ mission: missionKeySchema, step: stepKeySchema })
      .nullable()
      .meta({
        description:
          "The first open step the learner can do now, from the current goal's mission first; null when every open step is blocked",
      }),
  })
  .meta({
    description:
      "On Today and GET /v1/onboarding-missions, null without onboarding missions or once all are done or skipped. While they last, `missions` on Today is empty. Daily missions start the next local day after they end. On POST /v1/goals and answers to setup and profile questions, null unless this request finished a mission",
    id: "OnboardingMissions",
  });

export type OnboardingMissionsView = z.infer<typeof onboardingMissionsSchema>;

export const onboardingMissionsResponseSchema = z
  .object({ onboardingMissions: onboardingMissionsSchema.nullable() })
  .meta({ id: "OnboardingMissionsResponse" });

export const onboardingMissionSkipsInputSchema = z
  .strictObject({
    keys: z
      .array(z.enum(ONBOARDING_SKIP_KEYS))
      .min(1)
      .max(ONBOARDING_SKIP_KEYS.length)
      .meta({
        description:
          "Mission or step keys to skip. Every mission key skips them all. Skipping a skipped or done key changes nothing",
      }),
  })
  .meta({ id: "OnboardingMissionSkipsInput" });

export const onboardingSkipKeySchema = z.enum(ONBOARDING_SKIP_KEYS);
