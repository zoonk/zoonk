import "server-only";
import { put } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { getPrivateAudioFolder } from "@zoonk/utils/user-blobs";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  type SpokenAudio,
  isValidSpokenAudio,
} from "../library/language/_utils/hear-spoken-sentence";
import { getSession } from "../users/get-session";
import { hashSpokenAudio } from "./_utils/held-takes";
import { keptRecordingsWhere, unexpiredTakesWhere } from "./_utils/kept-recordings";
import { MAX_STORED_SPOKEN_TAKES, type ShareDisputedTakeResult } from "./spoken-take-contract";

/** Blob reads a file's type from its extension. */
function getRecordingExtension(mediaType: string): string {
  return mediaType === "audio/webm" ? "webm" : "m4a";
}

/**
 * The cap counts its claims, under the learner's lock, before the upload: two recordings sent at
 * once can't both take the last place. A take already claimed, by an earlier try of the same
 * upload, keeps its place.
 */
function claimRecordingPlace({ takeId, userId }: { takeId: string; userId: string }) {
  return writeLearnerChange<"claimed", "claimed" | "notFound" | "notWanted">(
    { userId },
    async (tx) => {
      const take = await tx.spokenTake.findFirst({
        select: { sharedAt: true },
        where: { ...unexpiredTakesWhere(), id: takeId, userId },
      });

      if (!take) {
        return unchanged("notFound");
      }

      if (take.sharedAt) {
        return unchanged("claimed");
      }

      const kept = await tx.spokenTake.count({ where: keptRecordingsWhere(userId) });

      if (kept >= MAX_STORED_SPOKEN_TAKES) {
        return unchanged("notWanted");
      }

      await tx.spokenTake.update({ data: { sharedAt: new Date() }, where: { id: takeId } });
      return "claimed";
    },
  );
}

/**
 * Keeps the recording of the learner's own disputed take for staff to listen to, only when its
 * bytes are the ones that were graded, privately at `audio/<userId>/<takeId>.<ext>`. A repeat
 * answers the same.
 */
export async function shareDisputedTake({
  audio,
  takeId,
}: {
  audio: SpokenAudio;
  takeId: string;
}): Promise<ShareDisputedTakeResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const take = isUuid(takeId)
    ? await prisma.spokenTake.findFirst({ where: { ...unexpiredTakesWhere(), id: takeId, userId } })
    : null;

  if (!take) {
    return { status: "notFound" };
  }

  if (!(await isValidSpokenAudio(audio)) || hashSpokenAudio(audio) !== take.audioSha256) {
    return { status: "invalidAudio" };
  }

  if (take.recordingUrl) {
    return { status: "stored" };
  }

  if (!isPrivateBlobStoreConfigured()) {
    return { status: "notWanted" };
  }

  const place = await claimRecordingPlace({ takeId: take.id, userId });

  if (place !== "claimed") {
    return { status: place };
  }

  const { data: blob, error } = await safeAsync(() =>
    put(
      `${getPrivateAudioFolder(userId)}${take.id}.${getRecordingExtension(take.mediaType)}`,
      Buffer.from(audio.bytes),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: take.mediaType,
        ...getPrivateBlobStore(),
      },
    ),
  );

  if (error) {
    await prisma.spokenTake.updateMany({
      data: { sharedAt: null },
      where: { id: take.id, recordingUrl: null },
    });

    throw error;
  }

  const { count } = await prisma.spokenTake.updateMany({
    data: { recordingUrl: blob.url },
    where: { id: take.id, recordingUrl: null, userId },
  });

  if (count > 0) {
    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Disputed Recording Sent",
            properties: { surface: take.surface, target_language: take.language },
          },
        ],
        userId,
      }),
    );
  }

  return { status: "stored" };
}
