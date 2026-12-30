import { GoalKind, StudyBlockKind } from "@zoonk/db/enums";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ownedCertificateFactsSchema } from "../certificates/certificate-contract";
import { nextLevelOfferSchema } from "../goals/next-level-offer-contract";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import { pathStageSchema } from "../plans/path-stage-contract";
import { roadSchema, stageNumberSchema } from "../plans/stage-contract";
import { stopKindSchema } from "../stops/stop-kind-contract";
import { missionSchema } from "./mission-contract";
import { MISSION_KINDS } from "./missions/catalog";

const count = z.int().nonnegative();
const shareSchema = z.number().min(0).max(1);
const beat = z.object({ id: z.string() });

const award = beat.extend({
  carried: z.literal(true).optional(),
  shownAt: z.iso.datetime().nullable().optional(),
});

const stageWonFields = {
  brainPower: count.meta({ description: "Brain Power the lessons and the fight earned, added up" }),
  lessonsDone: count.meta({
    description: "Lessons studied since the fight before, without the known ones",
  }),
  next: z
    .object({
      lessons: z.int().positive(),
      number: z.int().positive(),
      title: z.string().meta({ description: "What the stage is called" }),
    })
    .nullable()
    .meta({ description: "The next stage with a lesson to do; null when none is left" }),
  number: stageNumberSchema,
};

const wonStageSchema = z.object(stageWonFields).meta({ id: "StudyStoryWonStage" });

export const doneBeatSchema = beat.extend({
  brainPower: count,
  correct: count,
  easier: z
    .boolean()
    .optional()
    .meta({
      description:
        "The review was one the learner asked for when lessons felt too hard, as its block's `easier`. Absent otherwise",
    }),
  kind: z.literal("done"),
  marks: z.array(z.enum(["right", "wrong", "partial", "skipped"])).optional(),
  mistakesFixed: count.optional(),
  netScore: z.int().nullable(),
  stage: pathStageSchema
    .extend({
      before: count.meta({ description: "`lessonsDone` before this activity" }),
      goalLessonsDone: count
        .nullable()
        .default(null)
        .meta({
          description:
            "Lessons studied or known in the whole goal, this one included. Null in a story told before they were counted",
        }),
    })
    .meta({ id: "StudyStoryStage" })
    .nullable()
    .default(null)
    .meta({
      description:
        "The stage the activity belongs to, as it stands after it. Null for a replay and for one opened outside a goal's path",
    }),
  taskKind: z.enum(StudyBlockKind),
  total: count,
});

export const duelOutcomeBeatSchema = beat.extend({
  answered: count,
  badgeId: uuidSchema().nullable(),
  brainPower: count,
  completes: wonStageSchema
    .nullable()
    .default(null)
    .meta({
      description:
        "What this win ended: every stage since the fight before, by the last one's number. Null for a loss and for a fight won before its lessons are over",
    }),
  correct: count,
  kind: z.literal("duelOutcome"),
  outcome: z.enum(["won", "lost"]),
  passMark: count,
  wins: count.optional(),
});

const stageEndSchema = z
  .object({
    goal: z
      .object({
        after: shareSchema.meta({ description: "The share of its lessons done with this stage" }),
        before: shareSchema.meta({ description: "The same without what was studied in it" }),
        displayName: z.string(),
        kind: z.enum(GoalKind),
        level: z
          .enum(CEFR_LEVELS)
          .nullable()
          .meta({
            description:
              "A language goal's: the level this stage teaches, whose lessons alone are counted. Null for every other goal, and when its lessons have no level",
          }),
      })
      .meta({ id: "StudyStoryGoalShare" }),
    number: stageNumberSchema,
    road: roadSchema,
  })
  .meta({ id: "StudyStoryStageEnd" });

/** The last lesson of a stage, or of a quick explanation: the fight or the call after it isn't awaited. */
export const blockBeatSchema = beat.extend({
  brainPower: count.meta({ description: "Brain Power the block's stops earned, added up" }),
  kind: z.literal("block"),
  lessonsDone: count.meta({ description: "Lessons studied in it, without the known ones" }),
  nextKind: stopKindSchema
    .nullable()
    .meta({ description: "The kind of the stop that comes next; null when nothing is left" }),
  stage: stageEndSchema
    .nullable()
    .default(null)
    .meta({
      description:
        "The stage it finished, with the goal's road and share as they stood then: `road.current` is where the learner goes next, an earlier stage when this one was studied out of order. Null for a quick explanation, and in a story told before short stages",
    }),
  stops: z.array(
    z
      .object({ kind: stopKindSchema, status: z.enum(["done", "skipped", "known"]) })
      .meta({ id: "StudyStoryStop" }),
  ),
  title: z.string().nullable().meta({ description: "What the stage is called" }),
});

export const stageWonBeatSchema = beat
  .extend({
    ...stageWonFields,
    by: z
      .enum(["call", "practice", "lesson"])
      .meta({ description: "What completed it; a fight's win says it on its own beat" }),
    kind: z.literal("stageWon"),
  })
  .meta({ description: "Only in stories told before short stages: a stage ends on its `block`" });

export const weekBeatSchema = beat.extend({
  days: z
    .array(
      z
        .object({
          date: z.iso.date(),
          studied: z
            .boolean()
            .meta({
              description:
                "Whether the learner finished an activity that day in the goal this one was studied in, or in any goal when it belongs to none",
            }),
        })
        .meta({ id: "StudyStoryWeekDay" }),
    )
    .length(DAYS_PER_WEEK)
    .meta({ description: "The learner-local week that holds `today`, Monday first" }),
  kind: z.literal("week"),
  reminder: z
    .object({
      channel: z.enum(["email", "push"]),
      time: z
        .string()
        .meta({
          description:
            'The local time the activity was finished, such as "19:15", rounded to a quarter hour',
        }),
      timeZone: z.string().meta({ description: "The IANA zone `time` is in" }),
    })
    .nullable()
    .meta({
      description:
        "The daily reminder this learner can be asked about: no channel is on, none was ever offered and the lesson belongs to a plan of theirs. `POST /me/study-reminder/offer` marks it offered. Null otherwise",
    }),
  today: z.iso.date().meta({ description: "The day the activity was finished on" }),
});

const storyBeatSchema = z
  .discriminatedUnion("kind", [
    doneBeatSchema,
    duelOutcomeBeatSchema,
    beat.extend({
      brainPower: count,
      color: z.enum(BELT_COLORS_ORDER),
      kind: z.literal("level"),
      level: count,
    }),
    beat.extend({
      change: brainPowerRewardSchema.optional(),
      kind: z.literal("energy"),
      reached: count,
    }),
    beat.extend({
      completed: z.array(z.enum(MISSION_KINDS)),
      kind: z.literal("missions"),
      offered: z.array(missionSchema),
    }),
    award.extend({
      beltStartBrainPower: count
        .optional()
        .meta({
          description:
            "Brain Power required for this belt when it was earned, not an additional award.",
        }),
      key: z.string(),
      kind: z.literal("milestone"),
      milestoneId: uuidSchema(),
      milestoneKind: z.enum(["belt", "buddyStage", "glasses"]),
    }),
    award.extend({
      certificate: ownedCertificateFactsSchema,
      code: z.string(),
      kind: z.literal("certificate"),
    }),
    weekBeatSchema,
    blockBeatSchema,
    stageWonBeatSchema,
    beat.extend({ kind: z.literal("nextLevel"), offer: nextLevelOfferSchema }),
  ])
  .meta({ id: "StudyStoryBeat" });

export const completionStorySchema = z
  .object({ beats: z.array(storyBeatSchema), completionId: uuidSchema(), version: z.literal(1) })
  .meta({ description: "Completion beats in presentation order.", id: "StudyCompletionStory" });

export type CompletionStory = z.infer<typeof completionStorySchema>;
export type StoryBeat = z.infer<typeof storyBeatSchema>;
