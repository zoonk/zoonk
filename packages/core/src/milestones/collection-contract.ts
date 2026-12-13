import { BuddyGlasses } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_CURSOR_LENGTH = 128;

const id = uuidSchema();
const count = z.int().nonnegative();

const collectionOpensSchema = z
  .discriminatedUnion("kind", [
    z
      .object({ goalId: id, kind: z.literal("stop"), setId: id, stopKey: z.string().min(1) })
      .meta({
        description: "A stop of the goal's open set or its review, started as Today starts it",
      }),
    z.object({ chapterId: id, kind: z.literal("call") }),
    z.object({ kind: z.literal("buddy") }),
    z.object({ kind: z.literal("examSpeaking") }),
    z.object({ kind: z.literal("mindMaps") }),
    z.object({ kind: z.literal("mistakes") }),
    z.object({ kind: z.literal("mockChooser") }),
    z.object({ kind: z.literal("today") }),
    z.object({ goalId: id, kind: z.literal("pronunciation") }),
  ])
  .meta({ id: "CollectionOpens" });

export const collectionGlassesSchema = z
  .object({
    current: count.optional(),
    glasses: z.enum(BuddyGlasses),
    opens: collectionOpensSchema.optional(),
    owned: z.boolean(),
    target: count.optional(),
  })
  .meta({ id: "CollectionGlasses" });

export const trophySchema = z
  .object({
    count: z.int().positive(),
    nextAt: count.nullable(),
    tier: z.enum(["bronze", "silver", "gold"]),
  })
  .meta({ id: "ChallengeWinsTrophy" });

export const challengeWinKindSchema = z.enum(["weeklyTrickster", "boss", "finalBoss"]);

const challengeWinSchema = z
  .object({
    earnedAt: z.iso.datetime(),
    id,
    kind: challengeWinKindSchema.nullable(),
    title: z.string().nullable(),
  })
  .meta({ id: "ChallengeWin" });

export const milestoneWinsQuerySchema = z
  .object({ cursor: z.base64url().max(MAX_CURSOR_LENGTH).optional() })
  .strict()
  .meta({ id: "MilestoneWinsQuery" });

export const milestoneWinsResponseSchema = z
  .object({ nextCursor: z.string().nullable(), wins: z.array(challengeWinSchema) })
  .meta({ id: "MilestoneWinsPage" });

export type ChallengeWin = z.infer<typeof challengeWinSchema>;
export type ChallengeWinKind = z.infer<typeof challengeWinKindSchema>;
export type CollectionOpens = z.infer<typeof collectionOpensSchema>;
export type CollectionGlasses = z.infer<typeof collectionGlassesSchema>;
export type MilestoneWinsInput = z.infer<typeof milestoneWinsQuerySchema>;
export type MilestoneWinsPage = z.infer<typeof milestoneWinsResponseSchema>;
