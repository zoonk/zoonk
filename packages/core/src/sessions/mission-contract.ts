import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { areaIdSchema } from "./block-identity";
import { MISSION_KINDS } from "./missions/catalog";

const idSchema = uuidSchema();
const countSchema = z.int().nonnegative();

const missionOpensSchema = z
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
          "Only on a mission an older plan saved: the title of its next block still to do, so a chapter's mission named the lesson it still asked.",
      }),
  })
  .meta({ id: "StudyMissionDetail" });

const missionWaitReasonSchema = z
  .enum(["challenge", "lessons"])
  .meta({
    description:
      "Only on a mission an older plan saved: why the block it opened couldn't start yet. Absent once it can start.",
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
          "Only on a mission an older plan saved: about how many minutes it still asked. Absent once done.",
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
          setId: idSchema.meta({
            description: "The stop's set, the same before and after it opens",
          }),
          stopKey: z.string().min(1),
        }),
        ...opensOutsideBlocks,
      ])
      .optional()
      .meta({ description: "Where the learner can complete the mission" }),
  })
  .meta({ description: "One of the day's missions, as it stands now", id: "GoalMission" });
