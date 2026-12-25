import { del, list, put } from "@vercel/blob";
import { deleteUserBlobs } from "@zoonk/auth/user-blobs";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeNextStatement } from "@zoonk/testing/before-next-statement";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { storeBlobUploads, storedAt } from "../_test-utils/blob-uploads";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { exportCurrentUserData } from "../users/export-current-user-data";
import {
  AUDIO,
  OTHER_AUDIO,
  SENTENCE,
  dropNextHeldTake,
  sayInLesson,
  sayInReplay,
  spokenLesson,
  spokenMistake,
} from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { shareDisputedTake } from "./share-disputed-take";
import {
  MAX_STORED_SPOKEN_TAKES,
  RECORDING_OFFER_HOURS,
  SPOKEN_TAKE_RETENTION_DAYS,
} from "./spoken-take-contract";
import { deleteExpiredSpokenTakes } from "./spoken-take-sweeps";

const MISSED = "How much is the hent?";
const STORE = "https://store.private.blob.vercel-storage.com";

async function learnerTake({ dispute = true }: { dispute?: boolean } = {}) {
  const [{ steps }, learner] = await Promise.all([spokenLesson(), userFixture()]);
  const [step] = steps;
  assert(step);
  mockSession(learner.id);
  const grade = await sayInLesson({ heard: MISSED, stepId: step.id });
  assert(grade.disputeId);

  if (dispute) {
    await disputeSpokenTake({ takeId: grade.disputeId });
  }

  return { learner, step, takeId: grade.disputeId };
}

/** Takes the learner already disputed and sent, `daysAgo` before now. */
async function keptTakes({
  count,
  daysAgo = 0,
  takeId,
}: {
  count: number;
  daysAgo?: number;
  takeId: string;
}) {
  const take = foundRow(await db.query.spokenTakes.findFirst({ where: { id: takeId } }));
  const at = new Date(Date.now() - daysAgo * MS_PER_DAY);
  const ids = Array.from({ length: count }, () => crypto.randomUUID());

  if (ids.length > 0) {
    await db
      .insert(tables.spokenTakes)
      .values(
        ids.map((id) => ({
          ...take,
          context: {},
          disputedAt: at,
          id,
          recordingUrl: `https://store.private.blob.vercel-storage.com/audio/${take.userId}/${id}.webm`,
          sharedAt: at,
          words: [],
        })),
      );
  }

  return ids;
}

/** Runs the retention sweep until no batch is left. */
async function sweepExpired() {
  let swept = await deleteExpiredSpokenTakes();

  while (swept.remaining) {
    // oxlint-disable-next-line no-await-in-loop -- Each batch waits for the last.
    swept = await deleteExpiredSpokenTakes();
  }
}

describe(shareDisputedTake, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    vi.mocked(put).mockReset();
    vi.mocked(del).mockReset();
    storeBlobUploads();
  });

  it("needs a signed-in learner", async () => {
    mockSession(null);

    await expect(
      shareDisputedTake({ audio: AUDIO, takeId: crypto.randomUUID() }),
    ).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("keeps only a disputed take of the learner's own", async () => {
    const { takeId: held } = await learnerTake({ dispute: false });

    await expect(shareDisputedTake({ audio: AUDIO, takeId: held })).resolves.toStrictEqual({
      status: "notFound",
    });

    const { takeId } = await learnerTake();
    await signInLearner();

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(put).not.toHaveBeenCalled();
  });

  it("refuses bytes other than the ones that were graded, and a file that isn't a recording", async () => {
    const { takeId } = await learnerTake();

    await expect(shareDisputedTake({ audio: OTHER_AUDIO, takeId })).resolves.toStrictEqual({
      status: "invalidAudio",
    });

    await expect(
      shareDisputedTake({ audio: { bytes: new Uint8Array(), mediaType: "audio/webm" }, takeId }),
    ).resolves.toStrictEqual({ status: "invalidAudio" });

    expect(put).not.toHaveBeenCalled();
  });

  it("takes only the bytes a lesson graded, even when a retry reused the grade with others", async () => {
    const [{ steps }, learner] = await Promise.all([spokenLesson(), userFixture()]);
    const [step] = steps;
    assert(step);
    mockSession(learner.id);
    const attemptId = crypto.randomUUID();

    // The database drops the request after the grade is saved, before the take is held.
    dropNextHeldTake();

    await expect(sayInLesson({ attemptId, heard: MISSED, stepId: step.id })).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    const retried = await sayInLesson({
      attemptId,
      audio: OTHER_AUDIO,
      heard: MISSED,
      stepId: step.id,
    });

    assert(retried.disputeId);
    await disputeSpokenTake({ takeId: retried.disputeId });

    await expect(
      shareDisputedTake({ audio: OTHER_AUDIO, takeId: retried.disputeId }),
    ).resolves.toStrictEqual({ status: "invalidAudio" });

    await expect(
      shareDisputedTake({ audio: AUDIO, takeId: retried.disputeId }),
    ).resolves.toStrictEqual({ status: "stored" });
  });

  it("takes only the bytes a notebook replay graded, even when a retry reused the grade with others", async () => {
    const learner = await userFixture();
    const { mistake, step } = await spokenMistake(learner.id);
    const attemptId = crypto.randomUUID();
    const replay = { attemptId, heard: MISSED, mistakeId: mistake.id, stepId: step.id };

    // The database drops the request after the grade is saved, before the take is held.
    dropNextHeldTake();

    await expect(sayInReplay(replay)).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    const retried = await sayInReplay({ ...replay, audio: OTHER_AUDIO });
    assert(retried.disputeId);
    await disputeSpokenTake({ takeId: retried.disputeId });

    await expect(
      shareDisputedTake({ audio: OTHER_AUDIO, takeId: retried.disputeId }),
    ).resolves.toStrictEqual({ status: "invalidAudio" });

    await expect(
      shareDisputedTake({ audio: AUDIO, takeId: retried.disputeId }),
    ).resolves.toStrictEqual({ status: "stored" });
  });

  it("keeps the graded recording privately in the learner's folder, once", async () => {
    const { learner, takeId } = await learnerTake();

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "stored",
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "stored",
    });

    expect(put).toHaveBeenCalledOnce();

    expect(vi.mocked(put).mock.calls[0]).toStrictEqual([
      `audio/${learner.id}/${takeId}.webm`,
      Buffer.from(AUDIO.bytes),
      {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "audio/webm",
        storeId: "store_private",
      },
    ]);

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({
      recordingUrl: expect.stringContaining(`audio/${learner.id}/${takeId}.webm`),
      sharedAt: expect.any(Date),
    });
  });

  it("keeps no more recordings than the cap, even when two take the last place at once", async () => {
    const { learner, step, takeId } = await learnerTake();
    await keptTakes({ count: MAX_STORED_SPOKEN_TAKES - 1, takeId });

    const second = await sayInLesson({ heard: MISSED, stepId: step.id });
    assert(second.disputeId);
    await disputeSpokenTake({ takeId: second.disputeId });

    const results = await Promise.all([
      shareDisputedTake({ audio: AUDIO, takeId }),
      shareDisputedTake({ audio: AUDIO, takeId: second.disputeId }),
    ]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "notWanted",
      "stored",
    ]);

    await expect(
      db.$count(
        tables.spokenTakes,
        matching.spokenTakes({ sharedAt: { isNotNull: true }, userId: learner.id }),
      ),
    ).resolves.toBe(MAX_STORED_SPOKEN_TAKES);
  });

  it("doesn't keep a recording when the private store isn't set up", async () => {
    const { takeId } = await learnerTake();
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notWanted",
    });

    expect(put).not.toHaveBeenCalled();
  });

  it("keeps the place when the upload fails, so trying again works", async () => {
    const { takeId } = await learnerTake();
    vi.mocked(put).mockRejectedValueOnce(new Error("Blob is down"));

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).rejects.toThrow("Blob is down");

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ recordingUrl: null, sharedAt: expect.any(Date) });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "stored",
    });
  });

  it("keeps counting a recording another try is still sending when one try fails", async () => {
    const { takeId } = await learnerTake();
    const { promise: sent, resolve: send } = Promise.withResolvers<null>();

    vi.mocked(put)
      .mockImplementationOnce(async (pathname) => {
        await sent;
        return storedAt({ pathname, url: `${STORE}/${pathname}` });
      })
      .mockRejectedValueOnce(new Error("Blob is down"));

    const first = shareDisputedTake({ audio: AUDIO, takeId });
    await vi.waitFor(() => expect(put).toHaveBeenCalledOnce());

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).rejects.toThrow("Blob is down");

    send(null);

    await expect(first).resolves.toStrictEqual({ status: "stored" });

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ recordingUrl: expect.any(String), sharedAt: expect.any(Date) });
  });

  it("takes no recording a day after the dispute, so no upload is on its way when retention ends", async () => {
    const { takeId } = await learnerTake();

    await db
      .update(tables.spokenTakes)
      .set({ disputedAt: new Date(Date.now() - (RECORDING_OFFER_HOURS + 1) * MS_PER_HOUR) })
      .where(eq(tables.spokenTakes.id, takeId));

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notWanted",
    });

    await expect(disputeSpokenTake({ takeId })).resolves.toMatchObject({
      recording: "notWanted",
      status: "disputed",
    });

    expect(put).not.toHaveBeenCalled();
  });

  it("deletes the file it wrote when the take went while it was being sent", async () => {
    const { learner, takeId } = await learnerTake();
    const url = `${STORE}/audio/${learner.id}/${takeId}.webm`;

    vi.mocked(put).mockImplementationOnce(async (pathname) => {
      await db.delete(tables.spokenTakes).where(eq(tables.spokenTakes.id, takeId));
      return storedAt({ pathname, url });
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(del).toHaveBeenCalledWith(url, expect.objectContaining({ storeId: "store_private" }));
  });

  it("leaves no file when the account is deleted while the recording is being sent", async () => {
    const { learner, takeId } = await learnerTake();
    const url = `${STORE}/audio/${learner.id}/${takeId}.webm`;

    vi.mocked(list).mockResolvedValue({
      blobs: [],
      cursor: undefined,
      folders: [],
      hasMore: false,
    } as never);

    vi.mocked(put).mockImplementationOnce(async (pathname) => {
      await deleteUserBlobs(learner.id);
      return storedAt({ pathname, url });
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(del).toHaveBeenCalledWith(url, expect.objectContaining({ storeId: "store_private" }));
  });

  it("deletes the copy a slower try wrote once retention ended, though a faster try saved the same address", async () => {
    const { learner, takeId } = await learnerTake();
    const url = `${STORE}/audio/${learner.id}/${takeId}.webm`;
    storeBlobUploads({ url });

    vi.mocked(put).mockImplementationOnce(async (pathname) => {
      await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
        status: "stored",
      });

      await db
        .update(tables.spokenTakes)
        .set({ disputedAt: new Date(Date.now() - (SPOKEN_TAKE_RETENTION_DAYS + 1) * MS_PER_DAY) })
        .where(eq(tables.spokenTakes.id, takeId));

      return storedAt({ pathname, url });
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(del).toHaveBeenCalledWith(url, expect.objectContaining({ storeId: "store_private" }));
  });

  it("keeps the recording of a take that moved to the learner's new account while it was sent", async () => {
    const [{ takeId }, account] = await Promise.all([learnerTake(), userFixture()]);

    vi.mocked(put).mockImplementationOnce(async (pathname) => {
      await db
        .update(tables.spokenTakes)
        .set({ userId: account.id })
        .where(eq(tables.spokenTakes.id, takeId));

      return storedAt({ pathname, url: `${STORE}/${pathname}` });
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "stored",
    });

    await expect(
      db.query.spokenTakes.findFirst({ where: { id: takeId } }).then(foundRow),
    ).resolves.toMatchObject({ recordingUrl: expect.any(String), userId: account.id });

    expect(del).not.toHaveBeenCalled();
  });

  it("deletes a disputed take and its recording once retention ends, and refuses it before the sweep does", async () => {
    const { learner, takeId } = await learnerTake();

    const [expired] = await keptTakes({
      count: 1,
      daysAgo: SPOKEN_TAKE_RETENTION_DAYS + 1,
      takeId,
    });

    const [recent] = await keptTakes({ count: 1, daysAgo: SPOKEN_TAKE_RETENTION_DAYS - 1, takeId });
    assert(expired && recent);

    await expect(shareDisputedTake({ audio: AUDIO, takeId: expired })).resolves.toStrictEqual({
      status: "notFound",
    });

    await sweepExpired();

    const deletedFiles = vi.mocked(del).mock.calls.flatMap(([files]) => [files].flat());

    expect(deletedFiles).toContain(
      `https://store.private.blob.vercel-storage.com/audio/${learner.id}/${expired}.webm`,
    );

    const left = await db.query.spokenTakes.findMany({
      columns: { id: true },
      where: { id: { in: [expired, recent, takeId] } },
    });

    expect(left.map((take) => take.id).toSorted()).toStrictEqual([recent, takeId].toSorted());
  });

  it("deletes a guest's recording from the guest's folder once retention ends, though its address wasn't saved before the guest signed up", async () => {
    const [{ learner: guest, takeId }, account] = await Promise.all([learnerTake(), userFixture()]);

    // The file is written, then the database drops the write that saves its address.
    beforeNextStatement(/^update "spoken_takes" set "recording_url"/u, () => {
      throw new Error("Connection lost");
    });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).rejects.toMatchObject({
      cause: { message: "Connection lost" },
    });

    // The guest signs up, which moves the take to their account, and retention ends.
    await db
      .update(tables.spokenTakes)
      .set({
        disputedAt: new Date(Date.now() - (SPOKEN_TAKE_RETENTION_DAYS + 1) * MS_PER_DAY),
        userId: account.id,
      })
      .where(eq(tables.spokenTakes.id, takeId));

    await sweepExpired();

    expect(vi.mocked(del).mock.calls.flatMap(([files]) => [files].flat())).toContain(
      `audio/${guest.id}/${takeId}.webm`,
    );

    await expect(db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, takeId))).resolves.toBe(0);
  });

  it("deletes what the grader heard with the take once retention ends", async () => {
    const { takeId } = await learnerTake();

    await expect(db.$count(tables.modelGrades, eq(tables.modelGrades.id, takeId))).resolves.toBe(1);

    await db
      .update(tables.spokenTakes)
      .set({ disputedAt: new Date(Date.now() - (SPOKEN_TAKE_RETENTION_DAYS + 1) * MS_PER_DAY) })
      .where(eq(tables.spokenTakes.id, takeId));

    await sweepExpired();

    await expect(
      Promise.all([
        db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, takeId)),
        db.$count(tables.modelGrades, eq(tables.modelGrades.id, takeId)),
      ]),
    ).resolves.toStrictEqual([0, 0]);
  });

  it("keeps an expired take that owns a recording until the private store can delete it", async () => {
    const { learner, takeId } = await learnerTake();

    const [kept] = await keptTakes({ count: 1, daysAgo: SPOKEN_TAKE_RETENTION_DAYS + 1, takeId });

    assert(kept);

    await db
      .update(tables.spokenTakes)
      .set({ disputedAt: new Date(Date.now() - (SPOKEN_TAKE_RETENTION_DAYS + 1) * MS_PER_DAY) })
      .where(eq(tables.spokenTakes.id, takeId));

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");
    await sweepExpired();

    expect(del).not.toHaveBeenCalled();

    await expect(
      db.query.spokenTakes.findMany({
        columns: { id: true },
        where: { id: { in: [kept, takeId] } },
      }),
    ).resolves.toStrictEqual([{ id: kept }]);

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    await sweepExpired();

    expect(vi.mocked(del).mock.calls.flatMap(([files]) => [files].flat())).toContain(
      `https://store.private.blob.vercel-storage.com/audio/${learner.id}/${kept}.webm`,
    );

    await expect(db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, kept))).resolves.toBe(0);
  });

  it("lists disputed takes in the learner's export, with when each is deleted", async () => {
    const { learner, step, takeId } = await learnerTake();
    await shareDisputedTake({ audio: AUDIO, takeId });
    await sayInLesson({ heard: MISSED, stepId: step.id });

    const exported = await exportCurrentUserData();
    assert(exported);
    const take = foundRow(await db.query.spokenTakes.findFirst({ where: { id: takeId } }));
    assert(take.disputedAt);

    expect(exported.language.disputedTakes).toStrictEqual([
      {
        deletesAt: new Date(take.disputedAt.getTime() + SPOKEN_TAKE_RETENTION_DAYS * MS_PER_DAY),
        disputedAt: take.disputedAt,
        language: "en",
        recordingUrl: expect.stringContaining(`audio/${learner.id}/${takeId}.webm`),
        sentence: SENTENCE,
      },
    ]);
  });
});
