import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { claimUsage } from "../../entitlements/claim-usage";
import { createPathOnboardingGoals } from "../../view-models/onboarding/create-onboarding-goals";
import { loadGoalMaterial } from "./goal-material";
import {
  answerGoalUploadRequest,
  dismissGoalUploadRequest,
  recordGoalResearchOutcome,
} from "./goal-upload-request";
import { hashDocument } from "./parse-document";
import { registerSourceUpload } from "./register-upload";
import type * as ClaimUsage from "../../entitlements/claim-usage";

// PostgreSQL does not guarantee which waiting writer takes the lock first; pause after the usage claim to queue the next writer.
vi.mock("../../entitlements/claim-usage", async (importOriginal) => {
  const actual = await importOriginal<typeof ClaimUsage>();
  return { ...actual, claimUsage: vi.fn(actual.claimUsage) };
});

/** A file still takes an upload when it's registered; pasted text takes none. */
function mockUploadedNotes({ text, userId }: { text: string; userId: string }) {
  const pathname = `sources/${userId}/${randomUUID()}-notes.md`;
  const url = `https://store.private.blob.vercel-storage.com/${pathname}`;
  const bytes = new TextEncoder().encode(text);

  vi.mocked(get).mockImplementation(async () => ({
    blob: {
      cacheControl: "",
      contentDisposition: "",
      contentType: "text/markdown",
      downloadUrl: url,
      etag: "etag",
      pathname,
      size: bytes.byteLength,
      uploadedAt: new Date(),
      url,
    },
    headers: new Headers(),
    statusCode: 200,
    stream: new Response(bytes).body!,
  }));

  return pathname;
}

async function setup() {
  const user = await userFixture();
  const goal = await goalFixture({ researchUploadReason: "noOfficialSource", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  mockSession(user.id);
  return { goal, plan, user };
}

describe("source writes", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([false, true])(
    "links material sent with a new goal in the goal's own write, even when another goal reads it (attached: %s)",
    async (attached) => {
      const { goal, plan, user } = await setup();

      await prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      });

      const source = await sourceFixture({ extractedText: "Physics notes on motion" });

      const link = await learnerSourceFixture({
        goalId: attached ? goal.id : null,
        sourceId: source.id,
        userId: user.id,
      });

      const created = await createPathOnboardingGoals({
        goals: [{ kind: "learn", language: "en", prompt: "Physics", title: "Physics" }],
        sourceIds: [source.id],
      });

      if (created.status !== "created" || !created.goals[0]) {
        throw new Error("Expected the new Physics goal");
      }

      const physics = created.goals[0].id;

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: plan.id } }),
      ).resolves.toMatchObject({
        inputVersion: plan.inputVersion,
        sourceVersion: plan.sourceVersion,
      });

      const material = [{ id: link.sourceId, text: "Physics notes on motion" }];

      await expect(loadGoalMaterial(physics)).resolves.toMatchObject(material);
      await expect(loadGoalMaterial(goal.id)).resolves.toMatchObject(attached ? material : []);
    },
  );

  it("takes the marker before answering an upload request and rolls back a concurrent loser", async () => {
    const { goal, user } = await setup();

    const sources = await Promise.all([
      sourceFixture({ extractedText: "Biology notes" }),
      sourceFixture({ extractedText: "Physics notes" }),
    ]);

    await Promise.all(
      sources.map((source) => learnerSourceFixture({ sourceId: source.id, userId: user.id })),
    );

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        tx.$queryRaw`SELECT id FROM goals WHERE id = ${goal.id}::uuid FOR UPDATE`,
      userId: user.id,
    });

    const pid = await holder.pid;

    const writes = Promise.all(
      sources.map((source) => answerGoalUploadRequest({ goalId: goal.id, sourceIds: [source.id] })),
    );

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
    } finally {
      holder.release();
      await Promise.all([holder.done, writes]);
    }

    await expect(
      prisma.goalSource.count({ where: { answeredAt: { not: null }, goalId: goal.id } }),
    ).resolves.toBe(1);
  });

  it.each(["private", "shared"] as const)(
    "takes a fresh marker after usage before the %s source write",
    async (kind) => {
      const { user } = await setup();
      const text = `Notes ${randomUUID()}`;

      if (kind === "shared") {
        await sourceFixture({
          contentHash: hashDocument({ bytes: new TextEncoder().encode(text), text }),
        });
      }

      const actual = await vi.importActual<typeof ClaimUsage>("../../entitlements/claim-usage");
      const claimed = Promise.withResolvers<null>();
      const resume = Promise.withResolvers<null>();

      vi.mocked(claimUsage).mockImplementationOnce(async (input) => {
        const decision = await actual.claimUsage(input);
        claimed.resolve(null);
        await resume.promise;
        return decision;
      });

      vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
      const pathname = mockUploadedNotes({ text, userId: user.id });
      const upload = registerSourceUpload({ kind: "file", language: "en", pathname });
      await claimed.promise;

      const holder = holdLearnerLock({ userId: user.id });

      try {
        const pid = await holder.pid;
        resume.resolve(null);
        await waitForBlockedStatement(pid, LEARNER_LOCK);

        await expect(prisma.source.count({ where: { ownerId: user.id } })).resolves.toBe(0);
        await expect(prisma.learnerSource.count({ where: { userId: user.id } })).resolves.toBe(0);
      } finally {
        resume.resolve(null);
        holder.release();
        await Promise.all([holder.done, upload]);
      }

      await expect(upload).resolves.toMatchObject({ status: "ready" });
    },
  );

  it.each(["dismiss", "outcome"] as const)(
    "takes the marker before goal rows and commits one concurrent %s",
    async (kind) => {
      const { goal, user } = await setup();

      const holder = holdLearnerLock({
        beforeCommit: (tx) =>
          tx.$queryRaw`SELECT id FROM goals WHERE id = ${goal.id}::uuid FOR UPDATE`,
        userId: user.id,
      });

      const pid = await holder.pid;

      const write = () =>
        kind === "dismiss"
          ? dismissGoalUploadRequest({ goalId: goal.id })
          : recordGoalResearchOutcome({ goalId: goal.id, uploadReason: "classMaterial" });

      const writes = Promise.all([write(), write()]);

      try {
        await waitForBlockedStatement(pid, LEARNER_LOCK, 2);
      } finally {
        holder.release();
        await Promise.all([holder.done, writes]);
      }

      await expect(writes).resolves.toHaveLength(2);
    },
  );
});
