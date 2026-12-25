import { del, list } from "@vercel/blob";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { storeBlobUploads } from "../_test-utils/blob-uploads";
import { mockSession } from "../_test-utils/mock-session";
import { deleteInactiveGuests } from "../guests/delete-inactive-guests";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { AUDIO, SENTENCE, sayInLesson, spokenLesson } from "./_test-utils/spoken-takes";
import { disputeSpokenTake } from "./dispute-spoken-take";
import { shareDisputedTake } from "./share-disputed-take";

const MISSED = "How much is the hent?";

async function learnerInLesson({ count = 1, guest = false } = {}) {
  const [user, { lesson, steps }] = await Promise.all([userFixture(), spokenLesson(count)]);

  if (guest) {
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
  }

  mockSession(user.id);
  await lessonRunFixture({ lessonId: lesson.id, userId: user.id });

  const [first, second] = steps;
  assert(first);

  const take = { attemptId: crypto.randomUUID(), heard: MISSED, stepId: first.id };
  const grade = await sayInLesson(take);

  expect(grade.disputeId).toBe(grade.attemptId);

  return { grade, second, take, user };
}

describe("held take lifecycle", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("a cached lesson grade no longer offers a counted take for dispute", async () => {
    const { grade, second, take } = await learnerInLesson({ count: 2 });
    assert(second);
    await sayInLesson({ heard: SENTENCE, stepId: second.id });

    await expect(disputeSpokenTake({ takeId: grade.attemptId })).resolves.toMatchObject({
      status: "counted",
    });

    await expect(sayInLesson(take)).resolves.toMatchObject({
      attemptId: grade.attemptId,
      disputeId: null,
    });
  });

  it("an expired recording is never requested from the learner", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
    const { grade } = await learnerInLesson();
    const takeId = grade.attemptId;
    await disputeSpokenTake({ takeId });

    await db
      .update(tables.spokenTakes)
      .set({ disputedAt: new Date(Date.now() - 91 * MS_PER_DAY) })
      .where(eq(tables.spokenTakes.id, takeId));

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(disputeSpokenTake({ takeId })).resolves.toStrictEqual({
      recording: "notWanted",
      status: "disputed",
    });
  });

  it("an inactive-guest sweep does not erase a recording already transferred to the account", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");

    const [{ grade, user }, account] = await Promise.all([
      learnerInLesson({ guest: true }),
      userFixture(),
    ]);

    const takeId = grade.attemptId;

    await db
      .update(tables.users)
      .set({ createdAt: new Date(Date.now() - 31 * MS_PER_DAY) })
      .where(eq(tables.users.id, user.id));

    const audioFolder = `audio/${user.id}/`;
    const recordingPath = `${audioFolder}${takeId}.webm`;
    const recordingUrl = `https://store.private.blob.vercel-storage.com/${recordingPath}`;
    storeBlobUploads({ url: recordingUrl });

    await disputeSpokenTake({ takeId });

    await expect(shareDisputedTake({ audio: AUDIO, takeId })).resolves.toStrictEqual({
      status: "stored",
    });

    vi.mocked(list).mockImplementation(async (options) => {
      if (options?.prefix !== audioFolder) {
        return { blobs: [], hasMore: false };
      }

      await linkGuestAccount({ account, guestUserId: user.id });

      return {
        blobs: [
          {
            downloadUrl: recordingUrl,
            etag: "",
            pathname: recordingPath,
            size: AUDIO.bytes.length,
            uploadedAt: new Date(),
            url: recordingUrl,
          },
        ],
        hasMore: false,
      };
    });

    const [sweep] = await Promise.allSettled([deleteInactiveGuests()]);

    await expect(db.query.spokenTakes.findFirst({ where: { id: takeId } })).resolves.toMatchObject({
      recordingPath,
      recordingUrl,
      userId: account.id,
    });

    const deletedFiles = vi.mocked(del).mock.calls.flatMap(([files]) => [files].flat());

    expect(deletedFiles).not.toContain(recordingUrl);
    expect(deletedFiles).not.toContain(recordingPath);
    expect(sweep?.status).toBe("fulfilled");
  });

  it("the same lesson recording retried after guest linking retains its original take", async () => {
    const [{ grade, take, user }, account] = await Promise.all([
      learnerInLesson({ guest: true }),
      userFixture(),
    ]);

    await linkGuestAccount({ account, guestUserId: user.id });
    mockSession(account.id);
    vi.mocked(transcribeSpeech).mockClear();

    await expect(sayInLesson(take)).resolves.toMatchObject({
      attemptId: grade.attemptId,
      disputeId: grade.attemptId,
    });

    expect(transcribeSpeech).not.toHaveBeenCalled();

    await expect(disputeSpokenTake({ takeId: grade.attemptId })).resolves.toMatchObject({
      status: "disputed",
    });
  });
});
