import "server-only";
import { get } from "@vercel/blob";
import { type Filter, type SpokenTake, and, listOf, prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import {
  type DisputedTakeDetail,
  type DisputedTakeRecording,
  type DisputedTakeRow,
} from "../spoken-take-contract";
import { getRetentionEnd, unexpiredTakesWhere } from "./kept-recordings";

const gradedWordsSchema = z.array(
  z.object({
    heard: z.string().nullable(),
    status: z.enum(["correct", "different", "missed"]),
    text: z.string(),
  }),
);

/**
 * What staff can open at `now`: a disputed take with a kept recording, still within retention. A
 * page's read passes the request's instant (`getRequestInstant`), never a clock read in a render.
 */
export function listenableTakesWhere(now: Date): Filter<"SpokenTake"> {
  return (take, tools) => and(unexpiredTakesWhere(now)(take, tools), take.recordingUrl.isNotNull());
}

export function findListenableTake(takeId: string, now: Date) {
  return isUuid(takeId)
    ? prisma.orm.public.SpokenTake.where(listenableTakesWhere(now))
        .where({ id: takeId })
        .include("labeledBy", (labeledBy) => labeledBy.select("id", "name"))
        .first()
    : null;
}

type ListedTake = Pick<
  SpokenTake,
  | "disputedAt"
  | "focusWord"
  | "id"
  | "label"
  | "language"
  | "surface"
  | "targetText"
  | "userLanguage"
>;

export function toDisputedTakeRow(take: ListedTake): DisputedTakeRow {
  const disputedAt = take.disputedAt ?? new Date(0);

  return {
    disputedAt,
    expiresAt: getRetentionEnd(disputedAt),
    focusWord: take.focusWord,
    id: take.id,
    label: take.label,
    language: take.language,
    sentence: take.targetText,
    surface: take.surface,
    userLanguage: take.userLanguage,
  };
}

export function readGradedWords(take: Pick<SpokenTake, "words">) {
  return gradedWordsSchema.safeParse(take.words).data ?? [];
}

export function toDisputedTakeDetail(
  take: SpokenTake & { labeledBy: { id: string; name: string } | null },
): DisputedTakeDetail {
  const words = readGradedWords(take);

  return {
    ...toDisputedTakeRow(take),
    grader: { transcript: take.transcript, words },
    labeled:
      take.label && take.labeledAt
        ? {
            flaggedWords: listOf(take.flaggedWords),
            label: take.label,
            labeledAt: take.labeledAt,
            labeledBy: take.labeledBy,
            unscoredWords: listOf(take.unscoredWords),
          }
        : null,
    sentenceWords: words.map((word) => word.text),
  };
}

/** Streams a kept recording, never from a cache, and records who listened. */
export async function streamDisputedRecording({
  actor,
  take,
}: {
  actor: { clientId?: string; userId: string };
  take: Pick<SpokenTake, "id" | "mediaType" | "recordingUrl">;
}): Promise<DisputedTakeRecording | { status: "notFound" }> {
  if (!take.recordingUrl || !isPrivateBlobStoreConfigured()) {
    return { status: "notFound" };
  }

  const file = await get(take.recordingUrl, {
    access: "private",
    useCache: false,
    ...getPrivateBlobStore(),
  });

  auditDisputedTakeRead({ actor, event: "recording", takeId: take.id });

  if (!file?.stream) {
    return { status: "notFound" };
  }

  return {
    contentType: file.blob.contentType ?? take.mediaType,
    status: "ready",
    stream: file.stream,
  };
}

/** Every staff read of a disputed take is logged with who made it, like the generic staff reads. */
export function auditDisputedTakeRead({
  actor,
  event,
  takeId,
}: {
  actor: { clientId?: string; userId: string };
  event: "label" | "read" | "recording";
  takeId: string;
}) {
  logInfo(
    JSON.stringify({
      actorUserId: actor.userId,
      clientId: actor.clientId ?? null,
      event: `staff.spokenTakes.${event}`,
      takeId,
    }),
  );
}
