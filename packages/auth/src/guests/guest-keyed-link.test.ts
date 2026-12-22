import { randomUUID } from "node:crypto";
import { prisma, sql } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { waitForBlocked } from "./_test-utils/blocked-sessions";
import {
  createCertificate,
  createLearner,
  createLesson,
  createSkill,
} from "./_test-utils/learner-data";
import { moveKeyedRows } from "./_utils/merge-keyed-rows";
import { linkGuestAccount } from "./link-guest-account";

const OLDER = new Date("2026-09-01T00:00:00Z");

const insightDays = { seeded: 0 };

const TABLES = [
  "learner_skills",
  "milestones",
  "usage_records",
  "learner_sources",
  "memory_insights",
  "goal_understandings",
  "pronunciation_reviews",
  "step_example_lines",
  "saved_mind_maps",
  "saved_lessons",
  "learner_languages",
] as const;

type KeyedTable = (typeof TABLES)[number];

async function seedSharedRows({ table, userIds }: { table: KeyedTable; userIds: string[] }) {
  const key = randomUUID();

  switch (table) {
    case "learner_skills": {
      const skill = await createSkill();

      return Promise.all(
        userIds.map((userId) =>
          prisma.learnerSkill.create({
            data: {
              createdAt: OLDER,
              difficulty: 4,
              due: OLDER,
              lapses: 1,
              lastReviewedAt: OLDER,
              recallDays: 3,
              reps: 7,
              skillId: skill.id,
              stability: 5,
              state: "solid",
              updatedAt: OLDER,
              userId,
            },
          }),
        ),
      );
    }
    case "milestones":
      return Promise.all(
        userIds.map((userId) =>
          prisma.milestone.create({
            data: { earnedAt: OLDER, key, kind: "glasses", shownAt: OLDER, userId },
          }),
        ),
      );
    case "usage_records":
      return Promise.all(
        userIds.map((userId) =>
          prisma.usageRecord.create({
            data: {
              costMicros: 123,
              createdAt: OLDER,
              generated: true,
              kind: "lessonStart",
              seconds: 17,
              targetId: key,
              userId,
            },
          }),
        ),
      );
    case "learner_sources": {
      const source = await prisma.source.create({
        data: {
          contentHash: key,
          fetchedAt: OLDER,
          identityKey: key,
          kind: "official",
          language: "en",
          title: "Shared source",
        },
      });

      return Promise.all(
        userIds.map((userId) =>
          prisma.learnerSource.create({
            data: { createdAt: OLDER, origin: "research", sourceId: source.id, userId },
          }),
        ),
      );
    }
    case "memory_insights": {
      insightDays.seeded += 1;
      const localDate = new Date(Date.UTC(2026, 0, insightDays.seeded));

      return Promise.all(
        userIds.map((userId) =>
          prisma.memoryInsight.create({
            data: { createdAt: OLDER, inputHash: key, localDate, userId },
          }),
        ),
      );
    }
    case "goal_understandings":
      return Promise.all(
        userIds.map((userId) =>
          prisma.goalUnderstanding.create({
            data: {
              createdAt: OLDER,
              generatedAt: OLDER,
              language: "en",
              normalizedPrompt: `learn ${key}`,
              result: { kind: "learn" },
              updatedAt: OLDER,
              userId,
            },
          }),
        ),
      );
    case "pronunciation_reviews": {
      const organization = await prisma.organization.create({
        data: { name: "Words", slug: `guest-link-words-${key}` },
      });

      const word = await prisma.word.create({
        data: { organizationId: organization.id, targetLanguage: "es", word: `hola-${key}` },
      });

      return Promise.all(
        userIds.map((userId) =>
          prisma.pronunciationReview.create({
            data: {
              createdAt: OLDER,
              dueAt: OLDER,
              language: "es",
              stage: 2,
              updatedAt: OLDER,
              userId,
              userLanguage: "en",
              wordId: word.id,
            },
          }),
        ),
      );
    }
    case "step_example_lines": {
      const lesson = await createLesson();

      const step = await prisma.step.create({
        data: {
          content: {},
          kind: "explanation",
          lessonId: lesson.id,
          model: "test-model",
          position: 0,
          promptVersion: "test",
          runId: key,
        },
      });

      return Promise.all(
        userIds.map((userId) =>
          prisma.stepExampleLine.create({
            data: {
              contextKey: key,
              createdAt: OLDER,
              generatedAt: OLDER,
              model: "test-model",
              promptVersion: "test",
              runId: key,
              stepId: step.id,
              text: "An example about the learner",
              updatedAt: OLDER,
              userId,
            },
          }),
        ),
      );
    }
    case "saved_mind_maps":
      return Promise.all(
        userIds.map((userId) =>
          prisma.savedMindMap.create({
            data: {
              createdAt: OLDER,
              goalId: randomUUID(),
              kind: "chapter",
              targetId: key,
              title: "Saved chapter",
              userId,
            },
          }),
        ),
      );
    case "saved_lessons":
      return Promise.all(
        userIds.map((userId) =>
          prisma.savedLesson.create({
            data: {
              createdAt: OLDER,
              goalId: randomUUID(),
              lessonId: key,
              title: "Saved lesson",
              userId,
            },
          }),
        ),
      );
    case "learner_languages":
      return Promise.all(
        userIds.map((userId, index) =>
          prisma.learnerLanguage.create({
            data: {
              createdAt: OLDER,
              language: key,
              readingScript: index === 0 ? "Cyrl" : "Latn",
              updatedAt: OLDER,
              userId,
            },
          }),
        ),
      );
    default:
      throw new Error("Unknown keyed table");
  }
}

function readRows({ table, userId }: { table: KeyedTable; userId: string }) {
  const where = { userId };

  switch (table) {
    case "learner_skills":
      return prisma.learnerSkill.findMany({ where });
    case "milestones":
      return prisma.milestone.findMany({ where });
    case "usage_records":
      return prisma.usageRecord.findMany({ where });
    case "learner_sources":
      return prisma.learnerSource.findMany({ where });
    case "memory_insights":
      return prisma.memoryInsight.findMany({ where });
    case "goal_understandings":
      return prisma.goalUnderstanding.findMany({ where });
    case "pronunciation_reviews":
      return prisma.pronunciationReview.findMany({ where });
    case "step_example_lines":
      return prisma.stepExampleLine.findMany({ where });
    case "saved_mind_maps":
      return prisma.savedMindMap.findMany({ where });
    case "saved_lessons":
      return prisma.savedLesson.findMany({ where });
    case "learner_languages":
      return prisma.learnerLanguage.findMany({ where });
    default:
      throw new Error("Unknown keyed table");
  }
}

describe("guest keyed-row linking", () => {
  it.each(TABLES)("links concurrent guests sharing %s", async (table) => {
    const [accountId, ...userIds] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      createLearner({ isAnonymous: true }),
    ]);

    const sourceRows = await seedSharedRows({ table, userIds });
    const release = Promise.withResolvers<null>();
    const ready = Promise.withResolvers<number>();

    const held = prisma.$transaction(
      async (transaction) => {
        await transaction.$queryRaw(sql`
          SELECT id FROM ${sql([table])} WHERE user_id = ANY(${userIds}::uuid[]) FOR UPDATE
        `);

        const [backend] = await transaction.$queryRaw<
          { pid: number }[]
        >`SELECT pg_backend_pid() AS pid`;

        ready.resolve(backend!.pid);
        await release.promise;
      },
      { timeout: 12_000 },
    );

    const blocker = await ready.promise;

    const linking = Promise.allSettled(
      userIds.map((guestUserId) =>
        prisma.$transaction((transaction) =>
          moveKeyedRows({ guestUserId, transaction, userId: accountId }),
        ),
      ),
    );

    try {
      await waitForBlocked({ blocker, count: 2 });
    } finally {
      release.resolve(null);
      await held;
    }

    const outcomes = await linking;

    expect(outcomes).toMatchObject([{ status: "fulfilled" }, { status: "fulfilled" }]);

    const accountRows = await readRows({ table, userId: accountId });

    expect(accountRows).toHaveLength(1);

    expect(sourceRows.map((row) => ({ ...row, userId: accountId }))).toContainEqual(accountRows[0]);

    const remainingRows = await Promise.all(userIds.map((userId) => readRows({ table, userId })));

    expect(remainingRows).toStrictEqual([[], []]);
  });

  it.each(TABLES)(
    "retains the account's full %s snapshot on collision and moves unique rows",
    async (table) => {
      const [accountId, guestId] = await Promise.all([
        createLearner({ isAnonymous: false }),
        createLearner({ isAnonymous: true }),
      ]);

      const [accountRow] = await seedSharedRows({ table, userIds: [accountId, guestId] });
      const [uniqueRow] = await seedSharedRows({ table, userIds: [guestId] });

      await prisma.$transaction((transaction) =>
        moveKeyedRows({ guestUserId: guestId, transaction, userId: accountId }),
      );

      const accountRows = await readRows({ table, userId: accountId });

      expect(accountRows).toHaveLength(2);
      expect(accountRows).toContainEqual(accountRow);
      expect(accountRows).toContainEqual({ ...uniqueRow, userId: accountId });
    },
  );
});

describe("guest certificate linking", () => {
  it("keeps the account's certificate on a key both hold and moves the guest's others", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const [accountRow, , uniqueRow] = await Promise.all([
      createCertificate({ key: "es:A1", userId: accountId }),
      createCertificate({ key: "es:A1", userId: guestId }),
      createCertificate({ key: "es:A2", userId: guestId }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.certificate.findMany({ orderBy: { key: "asc" }, where: { userId: accountId } }),
    ).resolves.toStrictEqual([accountRow, { ...uniqueRow, userId: accountId }]);
  });

  it("issues the guest's certificates when the account has Plus", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await Promise.all([
      createCertificate({ key: "es:A1", userId: guestId }),
      prisma.subscription.create({
        data: { plan: "plus", referenceId: accountId, status: "active", userId: accountId },
      }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      prisma.certificate.findMany({ select: { issuedAt: true }, where: { userId: accountId } }),
    ).resolves.toStrictEqual([{ issuedAt: expect.any(Date) }]);
  });
});

describe("guest lesson start accounting", () => {
  it("preserves start instants, including when an account has an unstarted preparation for the same lesson", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const shared = randomUUID();
    const unique = randomUUID();

    await prisma.usageRecord.create({
      data: {
        countedAt: null,
        generated: true,
        kind: "lessonStart",
        targetId: shared,
        userId: accountId,
      },
    });

    await prisma.usageRecord.createMany({
      data: [shared, unique].map((targetId) => ({
        countedAt: OLDER,
        kind: "lessonStart",
        targetId,
        userId: guestId,
      })),
    });

    await prisma.$transaction((transaction) =>
      moveKeyedRows({ guestUserId: guestId, transaction, userId: accountId }),
    );

    const rows = await prisma.usageRecord.findMany({
      where: { kind: "lessonStart", userId: accountId },
    });

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.countedAt)).toStrictEqual([OLDER, OLDER]);
    await expect(prisma.usageRecord.count({ where: { userId: guestId } })).resolves.toBe(0);
  });
});

describe("guest company linking", () => {
  it("joins both sides' ties to a company, keeping what each agreed to and the goal the guest was on", async () => {
    const [accountId, guestId, shared, onlyGuest] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      prisma.organization.create({ data: { name: "Papertrail", slug: `test-${randomUUID()}` } }),
      prisma.organization.create({ data: { name: "Harbor", slug: `test-${randomUUID()}` } }),
    ]);

    const goal = await prisma.goal.create({
      data: {
        displayName: "Late invoices",
        kind: "learn",
        language: "en",
        organizationId: shared.id,
        prompt: "My customers pay late",
        subjectIsDiscipline: false,
        title: "Late invoices",
        userId: guestId,
      },
    });

    await prisma.brandPerson.createMany({
      data: [
        { consentedAt: OLDER, organizationId: shared.id, userId: accountId },
        { currentGoalId: goal.id, organizationId: shared.id, userId: guestId },
        { followedAt: OLDER, newsSeenAt: OLDER, organizationId: onlyGuest.id, userId: guestId },
      ],
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const people = await prisma.brandPerson.findMany({
      select: {
        consentedAt: true,
        currentGoalId: true,
        followedAt: true,
        newsSeenAt: true,
        organizationId: true,
      },
      where: { userId: accountId },
    });

    expect(new Map(people.map((person) => [person.organizationId, person]))).toStrictEqual(
      new Map([
        [
          shared.id,
          {
            consentedAt: OLDER,
            currentGoalId: goal.id,
            followedAt: null,
            newsSeenAt: null,
            organizationId: shared.id,
          },
        ],
        [
          onlyGuest.id,
          {
            consentedAt: null,
            currentGoalId: null,
            followedAt: OLDER,
            newsSeenAt: OLDER,
            organizationId: onlyGuest.id,
          },
        ],
      ]),
    );
  });
});
