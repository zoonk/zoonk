import { randomUUID } from "node:crypto";
import { del, list } from "@vercel/blob";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { spokenTakeFixture } from "@zoonk/testing/fixtures/spoken-takes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  captureAccountDeletionCleanup,
  deleteUserDependenciesBeforeAuthDelete,
} from "./account-deletion";

const APPLE_PROVIDER_ID = "apple";

const mocks = vi.hoisted(() => ({
  cancelStripeSubscription: vi.fn(),
  revokeStoredAppleAuthorization: vi.fn(),
}));

vi.mock("./providers/apple-revocation", () => ({
  revokeStoredAppleAuthorization: mocks.revokeStoredAppleAuthorization,
}));

vi.mock("@vercel/blob", () => ({ del: vi.fn(), list: vi.fn() }));

vi.mock("./stripe/client", () => ({
  stripeClient: { subscriptions: { cancel: mocks.cancelStripeSubscription } },
}));

function createTestUser() {
  const id = randomUUID();

  return db
    .insert(tables.users)
    .values({ email: `account-deletion-${id}@example.test`, id, name: "Deletion Test User" })
    .returning()
    .then(foundRow);
}

describe(deleteUserDependenciesBeforeAuthDelete, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cancelStripeSubscription.mockResolvedValue({ id: "sub_active" });
    mocks.revokeStoredAppleAuthorization.mockResolvedValue(true);
  });

  it("clears live-call ownership while preserving its cost record", async () => {
    const user = await createTestUser();

    const call = foundRow(
      await db
        .insert(tables.liveCallConnections)
        .values({
          conversationId: randomUUID(),
          costMicros: 123,
          deadlineAt: new Date(),
          heldSeconds: 60,
          state: "ended",
          userId: user.id,
        })
        .returning(),
    );

    await deleteUserDependenciesBeforeAuthDelete(user);
    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: call.id } }),
    ).resolves.toStrictEqual({ ...call, userId: null });
  });

  it("removes the learner's ties to companies, and only theirs", async () => {
    const [user, other, company] = await Promise.all([
      createTestUser(),
      createTestUser(),
      db
        .insert(tables.organizations)
        .values({ name: "Harbor", slug: `test-${randomUUID()}` })
        .returning()
        .then(foundRow),
    ]);

    const now = new Date();

    await db
      .insert(tables.brandPeople)
      .values(
        [user, other].map(({ id }) => ({
          consentedAt: now,
          followAgreedAt: now,
          followedAt: now,
          organizationId: company.id,
          userId: id,
        })),
      );

    await deleteUserDependenciesBeforeAuthDelete(user);
    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(
      db.query.brandPeople.findMany({
        columns: { userId: true },
        where: { organizationId: company.id },
      }),
    ).resolves.toStrictEqual([{ userId: other.id }]);
  });

  it("leaves the learner on the list of the company they work at, with no account behind the name", async () => {
    const [user, other] = await Promise.all([createTestUser(), createTestUser()]);

    const { id: organizationId } = foundRow(
      await db
        .insert(tables.organizations)
        .values({ kind: "teams", name: "Finch Home", slug: `teams-${randomUUID()}` })
        .returning(),
    );

    await db
      .insert(tables.teamsCompanies)
      .values({
        address: randomUUID(),
        country: "US",
        freeCourseById: user.id,
        languages: ["en"],
        organizationId,
        timeZone: "America/New_York",
      });

    await db.insert(tables.teamsPeople).values([
      { name: "Nina Park", organizationId, userId: user.id },
      { name: "Noah Fischer", organizationId, userId: other.id },
    ]);

    await db
      .insert(tables.practiceRuns)
      .values({ channel: "chat", organizationId, page: {}, userId: user.id });

    await deleteUserDependenciesBeforeAuthDelete(user);
    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    const [people, company, runs] = await Promise.all([
      db.query.teamsPeople.findMany({
        columns: { name: true, userId: true },
        orderBy: { name: "asc" },
        where: { organizationId },
      }),
      db.query.teamsCompanies.findFirst({ where: { organizationId } }).then(foundRow),
      db.$count(tables.practiceRuns, eq(tables.practiceRuns.organizationId, organizationId)),
    ]);

    expect(people).toStrictEqual([
      { name: "Nina Park", userId: null },
      { name: "Noah Fischer", userId: other.id },
    ]);

    // The company's one free course stays used, by nobody anybody can name.
    expect(company.freeCourseById).not.toBeNull();
    expect(company.freeCourseById).not.toBe(user.id);
    expect(runs).toBe(0);
  });

  it("takes back a company's invitations to a proved address, and only that one's", async () => {
    const [user, unproved, inviter, company] = await Promise.all([
      createTestUser(),
      createTestUser(),
      createTestUser(),
      db
        .insert(tables.organizations)
        .values({ name: "Harbor", slug: `test-${randomUUID()}` })
        .returning()
        .then(foundRow),
    ]);

    await db
      .insert(tables.invitations)
      .values(
        [user, unproved].map(({ email }) => ({
          email,
          expiresAt: new Date(),
          inviterId: inviter.id,
          organizationId: company.id,
          status: "accepted",
        })),
      );

    await deleteUserDependenciesBeforeAuthDelete({ ...user, emailVerified: true });
    await deleteUserDependenciesBeforeAuthDelete({ ...unproved, emailVerified: false });

    await expect(
      db.query.invitations.findMany({
        columns: { email: true },
        where: { organizationId: company.id },
      }),
    ).resolves.toStrictEqual([{ email: unproved.email }]);
  });

  it("clears the email on feedback the learner sent signed out, and only theirs", async () => {
    const id = randomUUID();

    const user = foundRow(
      await db
        .insert(tables.users)
        .values({ email: `ana_maria-${id}@example.test`, id, name: "Deletion Test User" })
        .returning(),
    );

    const [theirs, someoneElses] = await Promise.all([
      feedbackFixture({ email: user.email }),
      feedbackFixture({ email: `ana.maria-${id}@example.test` }),
    ]);

    await deleteUserDependenciesBeforeAuthDelete(user);

    await expect(
      db.query.feedback.findMany({
        columns: { email: true, id: true },
        orderBy: { email: "asc" },
        where: { id: { in: [theirs.id, someoneElses.id] } },
      }),
    ).resolves.toStrictEqual([
      { email: someoneElses.email, id: someoneElses.id },
      { email: null, id: theirs.id },
    ]);
  });

  it("cancels Stripe billing before removing the local subscription", async () => {
    const user = await createTestUser();

    const subscription = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          id: randomUUID(),
          plan: "plus",
          provider: "stripe",
          referenceId: user.id,
          status: "active",
          stripeSubscriptionId: `sub_${randomUUID()}`,
        })
        .returning(),
    );

    mocks.cancelStripeSubscription.mockImplementationOnce(async () => {
      await expect(
        db.query.subscriptions.findFirst({ where: { id: subscription.id } }),
      ).resolves.toBeDefined();

      return { id: subscription.stripeSubscriptionId };
    });

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(mocks.cancelStripeSubscription).toHaveBeenCalledExactlyOnceWith(
      subscription.stripeSubscriptionId,
    );

    await expect(
      db.query.subscriptions.findFirst({ where: { id: subscription.id } }),
    ).resolves.toBeUndefined();
  });

  it("cancels only live website subscriptions, even alongside a newer store purchase", async () => {
    const user = await createTestUser();

    const [live, ended] = await Promise.all(
      ["active", "canceled"].map((status) =>
        db
          .insert(tables.subscriptions)
          .values({
            plan: "plus",
            provider: "stripe",
            referenceId: user.id,
            status,
            stripeSubscriptionId: `sub_${randomUUID()}`,
          })
          .returning()
          .then(foundRow),
      ),
    );

    await db
      .insert(tables.subscriptions)
      .values({
        plan: "plus",
        provider: "apple",
        providerSubscriptionId: randomUUID(),
        referenceId: user.id,
        status: "active",
        userId: user.id,
      });

    await captureAccountDeletionCleanup({
      operation: () => deleteUserDependenciesBeforeAuthDelete(user),
    });

    expect(mocks.cancelStripeSubscription).toHaveBeenCalledExactlyOnceWith(
      live?.stripeSubscriptionId,
    );

    expect(mocks.cancelStripeSubscription).not.toHaveBeenCalledWith(ended?.stripeSubscriptionId);
  });

  it("attempts stored Apple revocation before removing local account state", async () => {
    const user = await createTestUser();
    const normalizedEmail = user.email.toLowerCase();

    const verificationIdentifiers = [
      `email-verification-otp-${normalizedEmail}`,
      `sign-in-otp-${normalizedEmail}`,
      `forget-password-otp-${normalizedEmail}`,
    ];

    await Promise.all([
      db
        .insert(tables.accounts)
        .values({
          accountId: `apple-${randomUUID()}`,
          idToken: "stored-id-token",
          providerId: APPLE_PROVIDER_ID,
          refreshToken: "stored-refresh-token",
          userId: user.id,
        }),
      db
        .insert(tables.verifications)
        .values(
          verificationIdentifiers.map((identifier) => ({
            expiresAt: new Date(Date.now() + 60_000),
            identifier,
            value: "123456",
          })),
        ),
    ]);

    mocks.revokeStoredAppleAuthorization.mockImplementationOnce(async () => {
      await expect(
        db.$count(
          tables.verifications,
          matching.verifications({ identifier: { in: [...verificationIdentifiers] } }),
        ),
      ).resolves.toBe(3);

      return false;
    });

    const cleanup = await captureAccountDeletionCleanup({
      operation: async () => {
        await deleteUserDependenciesBeforeAuthDelete(user);
        return "deleted" as const;
      },
    });

    expect(cleanup).toStrictEqual({ appleAuthorizationRevoked: false, result: "deleted" });

    expect(mocks.revokeStoredAppleAuthorization).toHaveBeenCalledExactlyOnceWith({
      idToken: "stored-id-token",
      refreshToken: "stored-refresh-token",
    });

    await expect(
      db.$count(
        tables.verifications,
        matching.verifications({ identifier: { in: [...verificationIdentifiers] } }),
      ),
    ).resolves.toBe(0);
  });
});

function listed({ cursor, urls }: { cursor?: string; urls: string[] }) {
  return {
    blobs: urls.map((url) => ({ url })),
    cursor,
    folders: [],
    hasMore: Boolean(cursor),
  } as never;
}

describe("deleting a learner's private files", () => {
  const PRIVATE_STORE = { storeId: "store_private" };

  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", PRIVATE_STORE.storeId);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("deletes every upload and private course picture in the learner's folders, page by page, before anything else", async () => {
    const user = await createTestUser();

    vi.mocked(list).mockImplementation(async (options) => {
      if (options?.prefix === `sources/${user.id}/`) {
        return options.cursor
          ? listed({ urls: ["https://blob.test/sources/b.pdf"] })
          : listed({ cursor: "next", urls: ["https://blob.test/sources/a.pdf"] });
      }

      return listed({ urls: [`https://blob.test/images/${user.id}/step.webp`] });
    });

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: `images/${user.id}/`, ...PRIVATE_STORE }),
    );

    expect(del).toHaveBeenCalledWith(["https://blob.test/sources/a.pdf"], PRIVATE_STORE);
    expect(del).toHaveBeenCalledWith(["https://blob.test/sources/b.pdf"], PRIVATE_STORE);

    expect(del).toHaveBeenCalledWith(
      [`https://blob.test/images/${user.id}/step.webp`],
      PRIVATE_STORE,
    );

    expect(vi.mocked(del).mock.invocationCallOrder[0]).toBeLessThan(
      mocks.cancelStripeSubscription.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    );
  });

  it("keeps an upload its publisher made public, which every learner now shares", async () => {
    const user = await createTestUser();
    const sharedUrl = `https://blob.test/sources/${user.id}/notice-${randomUUID()}.pdf`;
    const ownUrl = `https://blob.test/sources/${user.id}/notes-${randomUUID()}.pdf`;

    await db
      .insert(tables.sources)
      .values({
        blobUrl: sharedUrl,
        contentHash: randomUUID(),
        fetchedAt: new Date(),
        identityKey: randomUUID(),
        kind: "upload",
        language: "pt",
        title: "Edital",
        visibility: "public",
      });

    vi.mocked(list).mockImplementation(async (options) =>
      listed({ urls: options?.prefix === `sources/${user.id}/` ? [sharedUrl, ownUrl] : [] }),
    );

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(del).toHaveBeenCalledExactlyOnceWith([ownUrl], PRIVATE_STORE);
  });

  it("deletes the pictures of a private course that came from their guest, still in the guest's folder", async () => {
    const user = await createTestUser();
    const id = randomUUID();
    const movedUrl = `https://blob.test/images/${randomUUID()}/step-${id}.webp`;
    vi.mocked(list).mockResolvedValue(listed({ urls: [] }));

    await db
      .insert(tables.mediaAssets)
      .values({
        kind: "image",
        model: "test-model",
        ownerId: user.id,
        promptVersion: "test",
        reuseKey: `private:${user.id}:image:${id}`,
        runId: `test-run-${id}`,
        url: movedUrl,
        visibility: "private",
      });

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(del).toHaveBeenCalledExactlyOnceWith([movedUrl], PRIVATE_STORE);
  });

  it("deletes the mind map of a private chapter that came from their guest, still in the guest's folder", async () => {
    const user = await createTestUser();
    const id = randomUUID();
    const guestFolder = `https://blob.test/images/${randomUUID()}`;
    vi.mocked(list).mockResolvedValue(listed({ urls: [] }));

    await db
      .insert(tables.chapters)
      .values({
        description: "A chapter of the learner's own course",
        id,
        identityKey: `private:${user.id}:chapter:${id}`,
        language: "en",
        level: "beginner",
        model: "test-model",
        normalizedTitle: "my chapter",
        ownerId: user.id,
        promptVersion: "test",
        runId: `test-run-${id}`,
        slug: `my-chapter-${id}`,
        title: "My chapter",
        visibility: "private",
      });

    await db
      .insert(tables.chapterMindMaps)
      .values({
        chapterId: id,
        imageUrl: `${guestFolder}/map-${id}.webp`,
        language: "en",
        status: "completed",
        thumbnailUrl: `${guestFolder}/map-${id}-small.webp`,
      });

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(del).toHaveBeenCalledExactlyOnceWith(
      [`${guestFolder}/map-${id}.webp`, `${guestFolder}/map-${id}-small.webp`],
      PRIVATE_STORE,
    );
  });

  it("deletes recordings the learner sent of disputed takes, their guest's included, and their takes with the account", async () => {
    const user = await createTestUser();
    const guestId = randomUUID();
    vi.mocked(list).mockResolvedValue(listed({ urls: [] }));

    const take = (folder: string, { saved }: { saved: boolean }) => {
      const id = randomUUID();
      const recordingPath = `audio/${folder}/${id}.webm`;

      return {
        audioSha256: "0".repeat(64),
        context: {},
        disputedAt: new Date(),
        id,
        language: "en",
        mediaType: "audio/webm",
        questionId: randomUUID(),
        recordingPath,
        recordingUrl: saved
          ? `https://store.private.blob.vercel-storage.com/${recordingPath}`
          : null,
        sharedAt: new Date(),
        surface: "lesson" as const,
        targetText: "How much is the rent?",
        transcript: "How much is the hent?",
        userId: user.id,
        userLanguage: "pt",
        words: [],
      };
    };

    // The last one's file was written, but saving its address failed before the guest signed up.
    const takes = [
      take(user.id, { saved: true }),
      take(guestId, { saved: true }),
      take(guestId, { saved: false }),
    ];

    if (takes.length > 0) {
      await db.insert(tables.spokenTakes).values(takes);
    }

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: `audio/${user.id}/`, ...PRIVATE_STORE }),
    );

    const deletedFiles = vi.mocked(del).mock.calls.flatMap(([files]) => [files].flat());

    expect(deletedFiles).toStrictEqual(
      expect.arrayContaining([takes[1]?.recordingUrl, takes[2]?.recordingPath]),
    );

    await db.delete(tables.users).where(eq(tables.users.id, user.id));

    await expect(
      db.$count(
        tables.spokenTakes,
        matching.spokenTakes({ id: { in: takes.map((item) => item.id) } }),
      ),
    ).resolves.toBe(0);
  });

  it("keeps a take until its recording is deleted, so a retry finds one that landed in a guest's folder late", async () => {
    const user = await createTestUser();
    const id = randomUUID();
    const recordingPath = `audio/${randomUUID()}/${id}.webm`;
    const recordingUrl = `https://store.private.blob.vercel-storage.com/${recordingPath}`;
    vi.mocked(list).mockResolvedValue(listed({ urls: [] }));

    await db
      .insert(tables.spokenTakes)
      .values({
        audioSha256: "0".repeat(64),
        context: {},
        disputedAt: new Date(),
        id,
        language: "en",
        mediaType: "audio/webm",
        questionId: randomUUID(),
        sharedAt: new Date(),
        surface: "lesson",
        targetText: "How much is the rent?",
        transcript: "How much is the hent?",
        userId: user.id,
        userLanguage: "pt",
        words: [],
      });

    // The upload the guest claimed attaches after the folders were emptied, before the takes go.
    const transaction = db.transaction.bind(db);

    vi.spyOn(db, "transaction").mockImplementationOnce(async (callback, options) => {
      await db
        .update(tables.spokenTakes)
        .set({ recordingPath, recordingUrl })
        .where(eq(tables.spokenTakes.id, id));

      return transaction(callback, options);
    });

    vi.mocked(del).mockRejectedValueOnce(new Error("Blob unavailable"));

    await expect(deleteUserDependenciesBeforeAuthDelete(user)).rejects.toThrow("Blob unavailable");

    await deleteUserDependenciesBeforeAuthDelete(user);

    expect(vi.mocked(del).mock.calls.map(([files]) => files)).toStrictEqual([
      [recordingUrl],
      [recordingUrl],
    ]);

    await expect(db.$count(tables.spokenTakes, eq(tables.spokenTakes.id, id))).resolves.toBe(0);
  });

  it("account deletion waits when its recording exists but the blob store is unavailable", async () => {
    const user = await createTestUser();
    const id = randomUUID();
    const recordingPath = `audio/${user.id}/${id}.webm`;
    const recordingUrl = `https://store.private.blob.vercel-storage.com/${recordingPath}`;

    await spokenTakeFixture({
      id,
      recordingPath,
      recordingUrl,
      sharedAt: new Date(),
      userId: user.id,
    });

    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");

    await expect(deleteUserDependenciesBeforeAuthDelete(user)).rejects.toThrow(
      "The private Blob store isn't configured",
    );

    await expect(db.query.spokenTakes.findFirst({ where: { id } })).resolves.toMatchObject({
      recordingPath,
      recordingUrl,
      userId: user.id,
    });
  });

  it("stops the deletion when the files can't be deleted, so a retry finishes it", async () => {
    const user = await createTestUser();
    vi.mocked(list).mockRejectedValue(new Error("Blob unavailable"));

    await expect(deleteUserDependenciesBeforeAuthDelete(user)).rejects.toThrow("Blob unavailable");
    expect(mocks.revokeStoredAppleAuthorization).not.toHaveBeenCalled();
  });
});
