import { collectionGlassesSchema, trophySchema } from "@zoonk/core/milestones/collection-contract";
import { learningBuddySchema } from "@zoonk/core/profile/learning-profile-contract";
import { studiedDaySchema } from "@zoonk/core/progress/studied-day-contract";
import { milestoneSchema } from "@zoonk/core/sessions/completion-contract";
import { goalMissionSchema } from "@zoonk/core/sessions/mission-contract";
import { BuddyGlasses, MasteryState } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { logicalDateSchema } from "./study-sessions";

export { milestoneWinsResponseSchema } from "@zoonk/core/milestones/collection-contract";

const countSchema = z.number().int().min(0);

const glassesSchema = z.enum(BuddyGlasses);

export const milestoneListResponseSchema = z
  .object({
    ceremony: milestoneSchema
      .nullable()
      .meta({ description: "The one milestone to celebrate next" }),
    glasses: z.array(collectionGlassesSchema),
    next: glassesSchema.nullable(),
    trophy: trophySchema.nullable(),
    worn: glassesSchema,
  })
  .meta({ id: "MilestoneList" });

const weekNumbersSchema = z.object({
  averageMinutes: countSchema,
  daysStudied: z.array(logicalDateSchema),
  minutes: countSchema,
  questions: countSchema,
});

const buddyDietSchema = z
  .object({ fixes: countSchema, newIdeas: countSchema, reviews: countSchema })
  .meta({ id: "BuddyDiet" });

export const weeklyRecapResponseSchema = z
  .object({
    badges: z.array(milestoneSchema),
    buddyAte: buddyDietSchema,
    challengeWins: countSchema.meta({
      description:
        "Every challenge won by the week's end, so the week shows the Challenge wins trophy's tier it had then",
    }),
    comparison: z.object({
      days: z.number().int(),
      minutes: z.number().int(),
      questions: z.number().int(),
    }),
    days: z.array(studiedDaySchema),
    lastWeek: weekNumbersSchema,
    nextFocus: z.object({ title: z.string() }).nullable(),
    ready: z
      .boolean()
      .meta({ description: "True from Sunday, when the week's logbook is complete" }),
    stagesCompleted: z
      .array(z.int().positive())
      .meta({ description: "The numbers of the plan's stages completed in the week" }),
    turnaround: z
      .object({
        from: z.number().min(0).max(1),
        name: z.string(),
        points: z.array(
          z.object({ accuracy: z.number().min(0).max(1).nullable(), date: logicalDateSchema }),
        ),
        reason: z.enum(["gold", "solid", "practice"]),
        rememberedOn: z.array(logicalDateSchema),
        skillId: uuidSchema(),
        state: z.enum(MasteryState),
        to: z.number().min(0).max(1),
      })
      .nullable(),
    week: weekNumbersSchema,
    weekEnd: logicalDateSchema,
    weekStart: logicalDateSchema,
  })
  .meta({ id: "WeeklyRecap" });

export const buddyStatusResponseSchema = z
  .object({
    belt: z.object({
      bpPerLevel: countSchema,
      bpToNextLevel: countSchema,
      color: z.string(),
      isMaxLevel: z.boolean(),
      level: countSchema,
      progressInLevel: countSchema,
      totalBrainPower: countSchema,
    }),
    buddy: learningBuddySchema,
    collection: z.object({ pairs: countSchema, wins: countSchema }),
    energy: z.object({
      current: z
        .number()
        .min(0)
        .max(100)
        .nullable()
        .meta({
          description:
            "Null until the learner has learned something: a new buddy has no Energy to show yet",
        }),
      state: z.enum(["napping", "awake", "glowing"]),
      studiedToday: z.boolean(),
    }),
    goalMissions: z.array(goalMissionSchema).optional(),
    nextStage: z
      .object({
        belt: z.string(),
        brainPowerToGo: countSchema,
        stage: z.enum(["baby", "young", "adult"]),
      })
      .nullable(),
    stage: z.enum(["baby", "young", "adult"]),
    thisWeek: buddyDietSchema,
    today: z
      .object({
        goalId: uuidSchema().meta({ description: "The goal whose day the missions are" }),
        localDate: logicalDateSchema.meta({
          description: "The current calendar date in the goal's time zone",
        }),
        missions: z.array(goalMissionSchema),
      })
      .nullable()
      .meta({
        description:
          "The active goal's day and its missions, the same as the goal's next set shows. Null without an active goal; reading the buddy never starts generation.",
      }),
  })
  .meta({ id: "BuddyStatus" });
