import { StudyBlockKind } from "@zoonk/db/enums";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ownedCertificateFactsSchema } from "../certificates/certificate-contract";
import { missionSchema } from "./mission-contract";
import { MISSION_KINDS } from "./missions/catalog";

const count = z.int().nonnegative();
const beat = z.object({ id: z.string() });

const seconds = count
  .nullable()
  .meta({
    description:
      "Seconds spent on the task from its recorded timing. Null when the duration is unknown.",
  });

const award = beat.extend({
  carried: z.literal(true).optional(),
  shownAt: z.iso.datetime().nullable().optional(),
});

export const storyBeatSchema = z
  .discriminatedUnion("kind", [
    beat.extend({
      brainPower: count,
      correct: count,
      kind: z.literal("done"),
      marks: z.array(z.enum(["right", "wrong", "partial"])).optional(),
      mistakesFixed: count.optional(),
      netScore: z.int().nullable(),
      seconds,
      taskKind: z.enum(StudyBlockKind),
      total: count,
    }),
    beat.extend({
      answered: count,
      badgeId: uuidSchema().nullable(),
      brainPower: count,
      correct: count,
      kind: z.literal("duelOutcome"),
      outcome: z.enum(["won", "lost"]),
      passMark: count,
      seconds,
      wins: count.optional(),
    }),
    beat.extend({
      brainPower: count,
      color: z.enum(BELT_COLORS_ORDER),
      kind: z.literal("level"),
      level: count,
    }),
    beat.extend({ kind: z.literal("energy"), reached: count }),
    beat.extend({
      bonus: z.object({ amount: count, paid: z.boolean() }),
      completed: z.array(z.enum(MISSION_KINDS)),
      kind: z.literal("missions"),
      offered: z.array(missionSchema),
    }),
    award.extend({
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
    beat.extend({
      chapterId: uuidSchema(),
      kind: z.literal("chapter"),
      lessons: count.optional(),
      title: z.string(),
    }),
  ])
  .meta({ id: "StudyStoryBeat" });

export const completionStorySchema = z
  .object({ beats: z.array(storyBeatSchema), completionId: uuidSchema(), version: z.literal(1) })
  .meta({ description: "Completion beats in presentation order.", id: "StudyCompletionStory" });

export type CompletionStory = z.infer<typeof completionStorySchema>;
export type StoryBeat = z.infer<typeof storyBeatSchema>;
