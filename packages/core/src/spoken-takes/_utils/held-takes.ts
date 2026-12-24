import "server-only";
import { createHash } from "node:crypto";
import {
  type Filter,
  type SpokenTakeSurface,
  type TransactionClient,
  and,
  prisma,
} from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { type JsonObject } from "@zoonk/utils/json";
import { normalizeContentType } from "@zoonk/utils/upload";
import { after } from "next/server";
import { z } from "zod";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { adoptStudyZone } from "../../learner/_utils/goal-time-zone";
import { type SpokenAudio } from "../../library/language/_utils/spoken-audio";
import { type SpokenWordResult } from "../../library/language/spoken-answer-match";

/** A held take another write already counted or deleted, so this write must count nothing. */
export const HELD_TAKE_GONE = "heldTakeGone";

export const DISPUTED_REVIEW_GRADE = { status: "disputed" } as const;

export function hashSpokenAudio(audio: SpokenAudio): string {
  return createHash("sha256").update(audio.bytes).digest("hex");
}

/**
 * The recording a grade judged. A grade saved for retries keeps it, so a retry that reuses the grade
 * holds the bytes that were graded, never the ones the retry sent.
 */
export const gradedRecordingSchema = z.object({
  audioSha256: z.hash("sha256"),
  mediaType: z.string(),
});

export type GradedRecording = z.infer<typeof gradedRecordingSchema>;

export function toGradedRecording(audio: SpokenAudio): GradedRecording {
  return { audioSha256: hashSpokenAudio(audio), mediaType: normalizeContentType(audio.mediaType) };
}

/**
 * Whether a saved grade can be reused: one whose `status` may hold a take, or that has no status
 * at all, must name the recording it judged. A grade saved before grades kept it is graded again.
 */
export function namesGradedRecording(saved: JsonObject, status: string): boolean {
  const mayHold = typeof saved.status !== "string" || saved.status === status;
  return !mayHold || gradedRecordingSchema.safeParse(saved.recording).success;
}

/** Dates become strings, as in every other stored snapshot. */
const storedContextSchema = z.record(z.string(), z.json());

export type HeldTake = {
  canHold?: (tx: TransactionClient) => Promise<boolean>;
  /** What counting the take later reads; the surface's schema reads it back. */
  context: object;
  focusWord?: string | null;
  id: string;
  language: string;
  lessonId?: string | null;
  practiceBlockId?: string | null;
  questionId: string;
  /** Only these bytes can be sent as the take's recording. */
  recording: GradedRecording;
  roundId?: string | null;
  /**
   * When the take was said, on the server's clock like every answer's arrival: an answer moves past
   * the takes held before it arrived.
   */
  saidAt: Date;
  startsPractice?: { goalId?: string; timeZone: string };
  surface: SpokenTakeSurface;
  targetText: string;
  transcript: string;
  userId: string;
  userLanguage: string;
  words: readonly SpokenWordResult[] | readonly JsonObject[];
};

/**
 * Holds a take heard as wrong instead of counting it. `counted` when its recording is already an
 * attempt, as when a grade runs again after the held take counted; a retry of a take still held,
 * or already disputed, holds the same row. It looks for the attempt and holds the row under the
 * learner's lock, which the write that counts a take also takes, so a retry never holds a take
 * again after it counted.
 */
export async function holdSpokenTake(take: HeldTake): Promise<"counted" | "held" | "unavailable"> {
  const count = await prisma.transaction(async (tx) => {
    await lockLearner(tx, { userId: take.userId });

    const counted = await tx.orm.public.Attempt.where({ id: take.id, userId: take.userId })
      .select("id")
      .first();

    if (counted) {
      return "counted" as const;
    }

    if (take.canHold && !(await take.canHold(tx))) {
      return "unavailable" as const;
    }

    const inserted = await insertHeldTake(tx, take);

    if (inserted && take.startsPractice) {
      await adoptStudyZone(tx, { ...take.startsPractice, now: take.saidAt, userId: take.userId });
    }

    return inserted;
  });

  if (typeof count === "string") {
    return count;
  }

  if (count > 0) {
    if (take.surface === "lesson" || take.startsPractice) {
      revalidateCacheTags([getUserProgressCacheTag(take.userId)]);
    }

    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Spoken Verdict Wrong",
            properties: { surface: take.surface, target_language: take.language },
          },
        ],
        userId: take.userId,
      }),
    );
  }

  return "held";
}

async function insertHeldTake(tx: TransactionClient, take: HeldTake): Promise<number> {
  const serialized = JSON.stringify(take.context);

  const count = await tx.orm.public.SpokenTake.createAndCount(
    [
      {
        audioSha256: take.recording.audioSha256,
        context: storedContextSchema.parse(JSON.parse(serialized)),
        createdAt: take.saidAt,
        focusWord: take.focusWord ?? null,
        id: take.id,
        language: take.language,
        lessonId: take.lessonId ?? null,
        mediaType: take.recording.mediaType,
        practiceBlockId: take.practiceBlockId ?? null,
        questionId: take.questionId,
        roundId: take.roundId ?? null,
        surface: take.surface,
        targetText: take.targetText,
        transcript: take.transcript,
        userId: take.userId,
        userLanguage: take.userLanguage,
        words: take.words.map((word) => ({ ...word })),
      },
    ],
    { onConflict: "skip" },
  );

  return count;
}

/** Under the learner's lock, the sweep can keep the row until its replay run is settled. */
export async function claimHeldTake(
  tx: TransactionClient,
  takeId: string,
  { keepForSettlement = false, userId }: { keepForSettlement?: boolean; userId?: string } = {},
): Promise<boolean> {
  const held = tx.orm.public.SpokenTake.where(heldTakeWhere(takeId, userId));

  if (keepForSettlement) {
    return Boolean(await held.select("id").first());
  }

  const count = await held.deleteAndCount();
  return count > 0;
}

/** Without a learner, whoever holds it: a caller that already owns the take. */
function heldTakeWhere(takeId: string, userId: string | undefined): Filter<"SpokenTake"> {
  return (take) =>
    and(
      take.disputedAt.isNull(),
      take.id.eq(takeId),
      ...(userId === undefined ? [] : [take.userId.eq(userId)]),
    );
}

/** A held take that can't count, such as one whose screen another answer already closed. */
export async function dropHeldTake(takeId: string, userId?: string): Promise<void> {
  await prisma.orm.public.SpokenTake.where(heldTakeWhere(takeId, userId)).deleteAndCount();
}
