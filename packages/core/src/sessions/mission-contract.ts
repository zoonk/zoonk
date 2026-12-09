import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { areaIdSchema } from "./block-identity";
import { FIRST_STEP_KINDS, MISSION_KINDS } from "./missions/catalog";

const idSchema = uuidSchema();
const countSchema = z.int().nonnegative();

export const missionOpensSchema = z
  .discriminatedUnion("kind", [
    z.object({ blockId: idSchema, kind: z.literal("block") }),
    z.object({ kind: z.literal("pronunciation") }),
    z.object({ chapterId: idSchema, kind: z.literal("call") }),
    z.object({ kind: z.literal("buddy") }),
    z.object({ areaId: areaIdSchema, kind: z.literal("areaPractice") }),
    z.object({ kind: z.literal("mockChooser") }),
  ])
  .meta({
    description:
      "Where the learner can complete the mission or first step. Opening this target is an explicit learner action; reading missions never starts generation.",
    id: "StudyMissionOpens",
  });

const missionDetailSchema = z
  .object({
    areaTitle: z.string().optional(),
    chapterTitle: z.string().optional(),
    count: countSchema.optional(),
    minutes: z.number().min(0).optional(),
    rematch: z.boolean().optional(),
    title: z
      .string()
      .optional()
      .meta({
        description:
          "For a mission done in the day's blocks: the queue title of its next block still to do, read with the mission, so a chapter's mission names the lesson it still asks.",
      }),
  })
  .meta({ id: "StudyMissionDetail" });

export const firstStepKindSchema = z.enum(FIRST_STEP_KINDS);

export const missionWaitReasonSchema = z
  .enum(["challenge", "lessons"])
  .meta({
    description:
      "Why the block this mission or first step opens can't start yet: a phase challenge waits for the day's lessons before it, or for the challenge before it. Absent once it can start.",
  });

export const missionSchema = z
  .object({
    detail: missionDetailSchema.optional(),
    done: countSchema,
    firstStep: z.boolean().optional(),
    kind: z.enum(MISSION_KINDS),
    minutes: z
      .number()
      .min(0)
      .optional()
      .meta({
        description:
          "About how many minutes a mission still to do asks: the planned minutes of its unfinished blocks (a waiting challenge's included), or an estimate for work outside the day's blocks. Absent once done.",
      }),
    opens: missionOpensSchema.optional(),
    status: z.enum(["todo", "done"]),
    total: countSchema,
    waitReason: missionWaitReasonSchema.optional(),
  })
  .meta({
    description:
      "An achievable mission for the learner's day, picked from their path and saved with the day's record when its first stop starts; until then each read picks it again. Reads update progress against the saved target; unavailable kinds are omitted, and an unfinished mission whose planned anchor was removed is dropped. Completed missions remain. A session still running after midnight keeps its original missions. Optional target and detail fields let clients open and describe each kind alongside the progress counters.",
    id: "StudyMission",
  });

const [, ...opensOutsideBlocks] = missionOpensSchema.options;

/** A mission done in a goal's path names its stop, which has no block until it starts. */
export const goalMissionSchema = missionSchema
  .omit({ minutes: true, waitReason: true })
  .extend({
    detail: missionDetailSchema.omit({ minutes: true }).optional(),
    opens: z
      .discriminatedUnion("kind", [
        z.object({
          goalId: idSchema,
          kind: z.literal("stop"),
          setId: idSchema
            .nullable()
            .meta({ description: "The stop's set, the same before and after it opens" }),
          stopKey: z.string().min(1),
        }),
        ...opensOutsideBlocks,
      ])
      .optional()
      .meta({ description: "Where the learner can complete the mission" }),
  })
  .meta({ description: "One of the day's missions, as it stands now", id: "GoalMission" });
