import { StudyBlockKind } from "@zoonk/db/enums";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ownedCertificateFactsSchema } from "../certificates/certificate-contract";
import { brainPowerRewardSchema } from "../milestones/milestone-reward";
import { nextLevelOfferSchema, stopKindSchema } from "../sets/set-contract";
import { missionSchema } from "./mission-contract";
import { MISSION_KINDS } from "./missions/catalog";

const count = z.int().nonnegative();
const beat = z.object({ id: z.string() });

const award = beat.extend({
  carried: z.literal(true).optional(),
  shownAt: z.iso.datetime().nullable().optional(),
});

export const doneBeatSchema = beat.extend({
  brainPower: count,
  correct: count,
  kind: z.literal("done"),
  marks: z.array(z.enum(["right", "wrong", "partial"])).optional(),
  mistakesFixed: count.optional(),
  netScore: z.int().nullable(),
  taskKind: z.enum(StudyBlockKind),
  total: count,
});

export const duelOutcomeBeatSchema = beat.extend({
  answered: count,
  badgeId: uuidSchema().nullable(),
  brainPower: count,
  correct: count,
  kind: z.literal("duelOutcome"),
  outcome: z.enum(["won", "lost"]),
  passMark: count,
  prizeBrainPower: count
    .optional()
    .meta({
      description: "Win prize included in brainPower. Zero on a loss, absent on older results.",
    }),
  wins: count.optional(),
});

export const chapterBeatSchema = beat.extend({
  chapterId: uuidSchema(),
  kind: z.literal("chapter"),
  lessons: count.optional(),
  title: z.string(),
});

export const setDoneBeatSchema = beat.extend({
  brainPower: count.meta({ description: "Brain Power the set's stops earned, added up" }),
  kind: z.literal("setDone"),
  lessonsDone: count.meta({ description: "Lessons studied in it, without the known ones" }),
  nextKind: stopKindSchema
    .nullable()
    .meta({ description: "The kind of the stop that comes next; null when none is ready" }),
  setId: uuidSchema(),
  stops: z.array(
    z
      .object({ kind: stopKindSchema, status: z.enum(["done", "skipped", "known"]) })
      .meta({ id: "StudyStorySetStop" }),
  ),
  title: z.string().nullable().meta({ description: "The set's `title`" }),
});

export const storyBeatSchema = z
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
    chapterBeatSchema,
    beat.extend({
      days: z
        .array(
          z
            .object({
              date: z.iso.date(),
              studied: z
                .boolean()
                .meta({
                  description: "Whether the learner finished an activity that day, in any goal",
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
            "The daily reminder this learner can be asked about: no channel is on and none was ever offered. `POST /me/study-reminder/offer` marks it offered. Null otherwise",
        }),
      today: z.iso.date().meta({ description: "The day the activity was finished on" }),
    }),
    setDoneBeatSchema,
    beat.extend({ kind: z.literal("nextLevel"), offer: nextLevelOfferSchema }),
  ])
  .meta({ id: "StudyStoryBeat" });

export const completionStorySchema = z
  .object({ beats: z.array(storyBeatSchema), completionId: uuidSchema(), version: z.literal(1) })
  .meta({ description: "Completion beats in presentation order.", id: "StudyCompletionStory" });

export type CompletionStory = z.infer<typeof completionStorySchema>;
export type StoryBeat = z.infer<typeof storyBeatSchema>;
