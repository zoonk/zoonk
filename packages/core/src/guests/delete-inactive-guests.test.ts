import { randomUUID } from "node:crypto";
import { del, list } from "@vercel/blob";
import { auth } from "@zoonk/auth";
import { countRows, found, prisma } from "@zoonk/db";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { spokenTakeFixture } from "@zoonk/testing/fixtures/spoken-takes";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { deleteInactiveGuests } from "./delete-inactive-guests";

function daysAgo(days: number) {
  return new Date(Date.now() - days * MS_PER_DAY);
}

async function createUser({
  createdDaysAgo,
  isAnonymous,
  sessionUsedDaysAgo,
}: {
  createdDaysAgo: number;
  isAnonymous: boolean;
  sessionUsedDaysAgo?: number;
}) {
  const user = await userFixture();

  await found(
    prisma.orm.public.User.where({ id: user.id }).updateAll({
      createdAt: daysAgo(createdDaysAgo),
      isAnonymous,
    }),
  );

  if (sessionUsedDaysAgo !== undefined) {
    await prisma.orm.public.Session.create({
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      token: randomUUID(),
      updatedAt: daysAgo(sessionUsedDaysAgo),
      userId: user.id,
    });
  }

  return user;
}

async function signInGuest() {
  const { headers, response } = await auth.api.signInAnonymous({ returnHeaders: true });
  const session = headers.getSetCookie().find((cookie) => cookie.includes("session_token="));

  return { cookie: session?.split(";")[0] ?? "", id: response.user.id };
}

describe(deleteInactiveGuests, () => {
  it("keeps a guest whose page reads keep its session going", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      const start = Date.now() - 40 * MS_PER_DAY;
      vi.setSystemTime(start);

      const guest = await signInGuest();

      for (const day of [20, 38]) {
        vi.setSystemTime(start + day * MS_PER_DAY);

        // oxlint-disable-next-line no-await-in-loop -- The visits happen one day after another.
        await auth.handler(
          new Request("http://localhost:9000/api/auth/get-session", {
            headers: { cookie: guest.cookie },
          }),
        );
      }

      vi.useRealTimers();
      await deleteInactiveGuests();

      await expect(
        prisma.orm.public.User.where({ id: guest.id }).select("id").first(),
      ).resolves.toStrictEqual({ id: guest.id });
    } finally {
      vi.useRealTimers();
    }
  });

  it("deletes guests with no activity for 30 days and keeps everyone else", async () => {
    const [inactiveGuest, returningGuest, newGuest, oldAccount] = await Promise.all([
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 40 }),
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 2 }),
      createUser({ createdDaysAgo: 5, isAnonymous: true }),
      createUser({ createdDaysAgo: 400, isAnonymous: false }),
    ]);

    const goal = await goalFixture({ userId: inactiveGuest.id });

    const { deleted } = await deleteInactiveGuests();

    expect(deleted).toBeGreaterThanOrEqual(1);

    const remaining = await prisma.orm.public.User.where((row) =>
      row.id.in([inactiveGuest.id, returningGuest.id, newGuest.id, oldAccount.id]),
    )
      .select("id")
      .all();

    expect(remaining.map((user) => user.id).toSorted()).toStrictEqual(
      [returningGuest.id, newGuest.id, oldAccount.id].toSorted(),
    );

    await expect(prisma.orm.public.Goal.where({ id: goal.id }).first()).resolves.toBeNull();
  });

  it("keeps what an inactive guest's study teaches everyone, with nothing pointing at them", async () => {
    const [guest, returningGuest, skill] = await Promise.all([
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 40 }),
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 2 }),
      skillFixture(),
    ]);

    const [item, returningItem] = await Promise.all([
      itemFixture({ skillId: skill.id }),
      itemFixture({ skillId: skill.id }),
    ]);

    const [feedback, returningAttempt] = await Promise.all([
      feedbackFixture({ email: "guest@example.test", message: "Loved the map", userId: guest.id }),
      attemptFixture({ isCorrect: true, itemId: returningItem.id, userId: returningGuest.id }),
      attemptFixture({ isCorrect: false, itemId: item.id, userId: guest.id }),
    ]);

    await deleteInactiveGuests();

    await expect(
      Promise.all([
        prisma.orm.public.AnonymousFirstAnswer.where({ itemId: item.id }).all(),
        prisma.orm.public.Feedback.where({ id: feedback.id }).first(),
      ]),
    ).resolves.toMatchObject([
      [{ isCorrect: false, itemId: item.id }],
      { email: null, message: "Loved the map", userId: null },
    ]);

    await expect(
      Promise.all([
        countRows(prisma.orm.public.Attempt.where({ id: returningAttempt.id })),
        countRows(prisma.orm.public.AnonymousFirstAnswer.where({ itemId: returningItem.id })),
      ]),
    ).resolves.toStrictEqual([1, 0]);
  });

  it("deletes the pictures of an inactive guest's private course before the guest", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

    const [guest, returningGuest] = await Promise.all([
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 40 }),
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 2 }),
    ]);

    const pictureUrl = `https://store.private.blob.vercel-storage.com/images/${guest.id}/step.webp`;

    await Promise.all(
      [guest, returningGuest].map((owner) =>
        mediaAssetFixture({ ownerId: owner.id, url: pictureUrl, visibility: "private" }),
      ),
    );

    vi.mocked(list).mockImplementation(
      async (options) =>
        ({
          blobs: options?.prefix === `images/${guest.id}/` ? [{ url: pictureUrl }] : [],
          cursor: undefined,
          folders: [],
          hasMore: false,
        }) as never,
    );

    await deleteInactiveGuests();

    expect(del).toHaveBeenCalledWith(
      [pictureUrl],
      expect.objectContaining({ storeId: "store_test" }),
    );

    expect(list).not.toHaveBeenCalledWith(
      expect.objectContaining({ prefix: `images/${returningGuest.id}/` }),
    );

    await expect(prisma.orm.public.User.where({ id: guest.id }).first()).resolves.toBeNull();

    vi.unstubAllEnvs();
  });

  it("deletes the files of an inactive guest whose only one is a sent recording or an upload", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

    const [speaker, uploader] = await Promise.all([
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 40 }),
      createUser({ createdDaysAgo: 45, isAnonymous: true, sessionUsedDaysAgo: 40 }),
    ]);

    const takeId = randomUUID();
    const store = "https://store.private.blob.vercel-storage.com";
    const recordingUrl = `${store}/audio/${speaker.id}/${takeId}.webm`;
    const uploadUrl = `${store}/sources/${uploader.id}/${randomUUID()}.pdf`;

    const source = await sourceFixture({
      blobUrl: uploadUrl,
      ownerId: uploader.id,
      visibility: "private",
    });

    await Promise.all([
      prisma.orm.public.SourceUpload.create({
        id: randomUUID(),
        sourceId: source.id,
        userId: uploader.id,
      }),
      spokenTakeFixture({
        disputedAt: daysAgo(40),
        id: takeId,
        recordingUrl,
        sharedAt: daysAgo(40),
        userId: speaker.id,
      }),
    ]);

    const folders = new Map([
      [`audio/${speaker.id}/`, recordingUrl],
      [`sources/${uploader.id}/`, uploadUrl],
    ]);

    vi.mocked(list).mockImplementation(async (options) => {
      const url = folders.get(options?.prefix ?? "");

      return {
        blobs: url ? [{ url }] : [],
        cursor: undefined,
        folders: [],
        hasMore: false,
      } as never;
    });

    await deleteInactiveGuests();

    expect(del).toHaveBeenCalledWith(
      [recordingUrl],
      expect.objectContaining({ storeId: "store_test" }),
    );

    expect(del).toHaveBeenCalledWith(
      [uploadUrl],
      expect.objectContaining({ storeId: "store_test" }),
    );

    await expect(
      countRows(prisma.orm.public.User.where((row) => row.id.in([speaker.id, uploader.id]))),
    ).resolves.toBe(0);

    vi.unstubAllEnvs();
  });

  it("deletes the mind map of an inactive guest's private chapter, and keeps a shared chapter's", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

    const guest = await createUser({
      createdDaysAgo: 45,
      isAnonymous: true,
      sessionUsedDaysAgo: 40,
    });

    const mapUrl = `https://store.private.blob.vercel-storage.com/images/${guest.id}/map.webp`;

    const [privateChapter, sharedChapter] = await Promise.all([
      libraryChapterFixture({ ownerId: guest.id, visibility: "private" }),
      libraryChapterFixture(),
    ]);

    const sharedMap = await prisma.orm.public.ChapterMindMap.create({
      chapterId: sharedChapter.id,
      imageUrl: "https://public.blob.vercel-storage.com/library/mind-maps/map.webp",
      language: "en",
      status: "completed",
    });

    await prisma.orm.public.ChapterMindMap.create({
      chapterId: privateChapter.id,
      imageUrl: mapUrl,
      language: "en",
      status: "completed",
    });

    vi.mocked(list).mockImplementation(
      async (options) =>
        ({
          blobs: options?.prefix === `images/${guest.id}/` ? [{ url: mapUrl }] : [],
          cursor: undefined,
          folders: [],
          hasMore: false,
        }) as never,
    );

    await deleteInactiveGuests();

    expect(del).toHaveBeenCalledWith([mapUrl], expect.objectContaining({ storeId: "store_test" }));

    await expect(
      prisma.orm.public.Chapter.where({ id: privateChapter.id }).first(),
    ).resolves.toBeNull();

    await expect(
      prisma.orm.public.ChapterMindMap.where({ id: sharedMap.id }).first(),
    ).resolves.not.toBeNull();

    vi.unstubAllEnvs();
  });
});
