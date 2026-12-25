import "server-only";
import { del, put } from "@vercel/blob";
import { type SpokenTake, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { getPrivateBlobStore, isPrivateBlobStoreConfigured } from "@zoonk/utils/private-blob-store";
import { getPrivateAudioFolder } from "@zoonk/utils/user-blobs";
import { isUuid } from "@zoonk/utils/uuid";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type SpokenAudio, isValidSpokenAudio } from "../library/language/_utils/spoken-audio";
import { hashSpokenAudio } from "./_utils/held-takes";
import {
  getRecordingOfferStart,
  keptRecordingsWhere,
  unexpiredTakesWhere,
} from "./_utils/kept-recordings";
import { MAX_STORED_SPOKEN_TAKES, type ShareDisputedTakeResult } from "./spoken-take-contract";

/** Blob reads a file's type from its extension. */
function getRecordingExtension(mediaType: string): string {
  return mediaType === "audio/webm" ? "webm" : "m4a";
}

type RecordingPlace = { path: string; status: "claimed" } | { status: "notFound" | "notWanted" };

/**
 * The cap counts its claims, under the learner's lock, before the upload: two recordings sent at
 * once can't both take the last place. A take keeps its place once claimed, even when its upload
 * fails, so a try of the same upload, at once or later, never has to take one again. The claim
 * keeps `path`, where the file goes, so every try writes it there and the sweeps find it even after
 * a guest's take moved to their account.
 */
function claimRecordingPlace({
  path,
  takeId,
  userId,
}: {
  path: string;
  takeId: string;
  userId: string;
}): Promise<RecordingPlace> {
  return writeLearnerChange<RecordingPlace>({ userId }, async (tx) => {
    const take = await tx.query.spokenTakes.findFirst({
      columns: { recordingPath: true, sharedAt: true },
      where: { ...unexpiredTakesWhere(), id: takeId, userId },
    });

    if (!take) {
      return unchanged({ status: "notFound" });
    }

    if (take.sharedAt) {
      return unchanged({ path: take.recordingPath ?? path, status: "claimed" });
    }

    const kept = await tx.$count(
      tables.spokenTakes,
      matching.spokenTakes(keptRecordingsWhere(userId)),
    );

    if (kept >= MAX_STORED_SPOKEN_TAKES) {
      return unchanged({ status: "notWanted" });
    }

    foundRow(
      await tx
        .update(tables.spokenTakes)
        .set({ recordingPath: path, sharedAt: new Date() })
        .where(eq(tables.spokenTakes.id, takeId))
        .returning({ id: tables.spokenTakes.id }),
    );

    return { path, status: "claimed" };
  });
}

/**
 * The take may have gone while its file was written, with the account or once retention ended, or
 * moved to the account a guest signed up with. Only a take still kept gets the file; otherwise the
 * file is deleted, since nothing would find it again. Another try of the same upload may have
 * attached it first; once retention ended, the sweep may already have deleted that copy, so this
 * one goes too.
 */
async function attachRecording({
  take,
  url,
  userId,
}: {
  take: Pick<SpokenTake, "id" | "language" | "surface">;
  url: string;
  userId: string;
}): Promise<ShareDisputedTakeResult> {
  const count =
    (
      await db
        .update(tables.spokenTakes)
        .set({ recordingUrl: url })
        .where(
          matching.spokenTakes({
            ...unexpiredTakesWhere(),
            id: take.id,
            recordingUrl: { isNull: true },
          }),
        )
    ).rowCount ?? 0;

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

    return { status: "stored" };
  }

  const attached = await db.query.spokenTakes.findFirst({
    columns: { id: true },
    where: { ...unexpiredTakesWhere(), id: take.id, recordingUrl: url },
  });

  if (attached) {
    return { status: "stored" };
  }

  await del(url, getPrivateBlobStore());
  return { status: "notFound" };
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
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;

  const take = isUuid(takeId)
    ? await db.query.spokenTakes.findFirst({
        where: { ...unexpiredTakesWhere(), id: takeId, userId },
      })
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

  const offered = take.disputedAt !== null && take.disputedAt >= getRecordingOfferStart();

  if (!offered || !isPrivateBlobStoreConfigured()) {
    return { status: "notWanted" };
  }

  const place = await claimRecordingPlace({
    path: `${getPrivateAudioFolder(userId)}${take.id}.${getRecordingExtension(take.mediaType)}`,
    takeId: take.id,
    userId,
  });

  if (place.status !== "claimed") {
    return { status: place.status };
  }

  const blob = await put(place.path, Buffer.from(audio.bytes), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: take.mediaType,
    ...getPrivateBlobStore(),
  });

  return attachRecording({ take, url: blob.url, userId });
}
