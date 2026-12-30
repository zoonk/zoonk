import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { waitForBlocked } from "./_test-utils/blocked-sessions";
import {
  createAccountWithGuests,
  createCertificate,
  createLearner,
  createLesson,
  createSkill,
} from "./_test-utils/learner-data";
import { moveKeyedRows } from "./_utils/merge-keyed-rows";
import { linkGuestAccount } from "./link-guest-account";

const OLDER = new Date("2026-09-01T00:00:00Z");
const NEWER = new Date("2026-09-02T00:00:00Z");

const TABLES = [
  "learner_skills",
  "milestones",
  "usage_records",
  "learner_sources",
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
          db
            .insert(tables.learnerSkills)
            .values({
              createdAt: OLDER,
              difficulty: 4,
              due: OLDER,
              helpedAt: OLDER,
              lapses: 1,
              lastReviewedAt: OLDER,
              recallDays: 3,
              reps: 7,
              skillId: skill.id,
              stability: 5,
              state: "solid",
              updatedAt: OLDER,
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    }
    case "milestones":
      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.milestones)
            .values({ earnedAt: OLDER, key, kind: "glasses", shownAt: OLDER, userId })
            .returning()
            .then(foundRow),
        ),
      );
    case "usage_records":
      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.usageRecords)
            .values({
              costMicros: 123,
              createdAt: OLDER,
              expiresAt: OLDER,
              generated: true,
              kind: "lessonStart",
              releasedAt: OLDER,
              seconds: 17,
              signings: 2,
              targetId: key,
              tutorRevision: 3,
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    case "learner_sources": {
      const source = foundRow(
        await db
          .insert(tables.sources)
          .values({
            contentHash: key,
            fetchedAt: OLDER,
            identityKey: key,
            kind: "official",
            language: "en",
            title: "Shared source",
          })
          .returning(),
      );

      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.learnerSources)
            .values({ createdAt: OLDER, origin: "research", sourceId: source.id, userId })
            .returning()
            .then(foundRow),
        ),
      );
    }
    case "goal_understandings":
      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.goalUnderstandings)
            .values({
              createdAt: OLDER,
              generatedAt: OLDER,
              language: "en",
              normalizedPrompt: `learn ${key}`,
              result: { kind: "learn" },
              updatedAt: OLDER,
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    case "pronunciation_reviews": {
      const organization = foundRow(
        await db
          .insert(tables.organizations)
          .values({ name: "Words", slug: `guest-link-words-${key}` })
          .returning(),
      );

      const word = foundRow(
        await db
          .insert(tables.words)
          .values({ organizationId: organization.id, targetLanguage: "es", word: `hola-${key}` })
          .returning(),
      );

      const sentence = foundRow(
        await db
          .insert(tables.sentences)
          .values({
            organizationId: organization.id,
            sentence: `¡Hola! ${key}`,
            targetLanguage: "es",
          })
          .returning(),
      );

      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.pronunciationReviews)
            .values({
              createdAt: OLDER,
              dueAt: OLDER,
              language: "es",
              sentenceId: sentence.id,
              stage: 2,
              updatedAt: OLDER,
              userId,
              userLanguage: "en",
              wordId: word.id,
            })
            .returning()
            .then(foundRow),
        ),
      );
    }
    case "step_example_lines": {
      const lesson = await createLesson();

      const step = foundRow(
        await db
          .insert(tables.steps)
          .values({
            content: {},
            kind: "explanation",
            lessonId: lesson.id,
            model: "test-model",
            position: 0,
            promptVersion: "test",
            runId: key,
          })
          .returning(),
      );

      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.stepExampleLines)
            .values({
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
            })
            .returning()
            .then(foundRow),
        ),
      );
    }
    case "saved_mind_maps":
      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.savedMindMaps)
            .values({
              createdAt: OLDER,
              goalId: randomUUID(),
              kind: "chapter",
              targetId: key,
              title: "Saved chapter",
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    case "saved_lessons":
      return Promise.all(
        userIds.map((userId) =>
          db
            .insert(tables.savedLessons)
            .values({
              createdAt: OLDER,
              goalId: randomUUID(),
              lessonId: key,
              title: "Saved lesson",
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    case "learner_languages":
      return Promise.all(
        userIds.map((userId, index) =>
          db
            .insert(tables.learnerLanguages)
            .values({
              createdAt: OLDER,
              language: key,
              readingScript: index === 0 ? "Cyrl" : "Latn",
              updatedAt: OLDER,
              userId,
            })
            .returning()
            .then(foundRow),
        ),
      );
    default:
      throw new Error("Unknown keyed table");
  }
}

function readRows({ table, userId }: { table: KeyedTable; userId: string }) {
  const where = { userId } satisfies Filter<"learnerSkills">;

  switch (table) {
    case "learner_skills":
      return db.query.learnerSkills.findMany({ where });
    case "milestones":
      return db.query.milestones.findMany({ where });
    case "usage_records":
      return db.query.usageRecords.findMany({ where });
    case "learner_sources":
      return db.query.learnerSources.findMany({ where });
    case "goal_understandings":
      return db.query.goalUnderstandings.findMany({ where });
    case "pronunciation_reviews":
      return db.query.pronunciationReviews.findMany({ where });
    case "step_example_lines":
      return db.query.stepExampleLines.findMany({ where });
    case "saved_mind_maps":
      return db.query.savedMindMaps.findMany({ where });
    case "saved_lessons":
      return db.query.savedLessons.findMany({ where });
    case "learner_languages":
      return db.query.learnerLanguages.findMany({ where });
    default:
      throw new Error("Unknown keyed table");
  }
}

describe("guest keyed-row linking", () => {
  it.each(TABLES)("links concurrent guests sharing %s", async (table) => {
    const { accountId, firstGuestId, secondGuestId } = await createAccountWithGuests();
    const userIds = [firstGuestId, secondGuestId];

    const sourceRows = await seedSharedRows({ table, userIds });
    const release = Promise.withResolvers<null>();
    const ready = Promise.withResolvers<number>();

    const held = db.transaction(
      async (transaction) => {
        await transaction.execute(sql`
          SELECT id FROM ${sql.identifier(table)} WHERE user_id = ANY(${sql.param(userIds)}::uuid[]) FOR UPDATE
        `);

        const [backend] = (
          await transaction.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`)
        ).rows;

        ready.resolve(backend!.pid);
        await release.promise;
      },
      { timeoutMs: 12_000 },
    );

    const blocker = await ready.promise;

    const linking = Promise.allSettled(
      userIds.map((guestUserId) =>
        db.transaction((transaction) =>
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

      await db.transaction((transaction) =>
        moveKeyedRows({ guestUserId: guestId, transaction, userId: accountId }),
      );

      const accountRows = await readRows({ table, userId: accountId });

      expect(accountRows).toHaveLength(2);
      expect(accountRows).toContainEqual(accountRow);
      expect(accountRows).toContainEqual({ ...uniqueRow, userId: accountId });
    },
  );
});

describe("guest practice newer than the account's", () => {
  it("brings back a word missed again, the last lesson on a skill and the day's mistakes practice", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const userIds = [accountId, guestId];

    const [reviews, skills] = await Promise.all([
      seedSharedRows({ table: "pronunciation_reviews", userIds }),
      seedSharedRows({ table: "learner_skills", userIds }),
    ]);

    const [guestRound] = await Promise.all([
      db
        .insert(tables.mistakePracticeRounds)
        .values({ id: randomUUID(), localDate: NEWER, scope: "notebook::", userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.mistakePracticeRounds)
        .values({ id: randomUUID(), localDate: OLDER, scope: "notebook::", userId: accountId }),
      db
        .update(tables.pronunciationReviews)
        .set({ dueAt: null, stage: 3, updatedAt: OLDER })
        .where(eq(tables.pronunciationReviews.userId, accountId)),
      db
        .update(tables.pronunciationReviews)
        .set({ dueAt: NEWER, stage: 0, updatedAt: NEWER })
        .where(eq(tables.pronunciationReviews.userId, guestId)),
      db
        .update(tables.learnerSkills)
        .set({ helpedAt: NEWER })
        .where(eq(tables.learnerSkills.userId, guestId)),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      readRows({ table: "pronunciation_reviews", userId: accountId }),
    ).resolves.toMatchObject([{ dueAt: NEWER, id: reviews[0]?.id, stage: 0 }]);

    await expect(readRows({ table: "learner_skills", userId: accountId })).resolves.toMatchObject([
      { helpedAt: NEWER, id: skills[0]?.id },
    ]);

    await expect(
      db.query.mistakePracticeRounds.findMany({
        where: { endedAt: { isNull: true }, userId: accountId },
      }),
    ).resolves.toStrictEqual([{ ...guestRound, userId: accountId }]);
  });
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
      db.query.certificates.findMany({ orderBy: { key: "asc" }, where: { userId: accountId } }),
    ).resolves.toStrictEqual([accountRow, { ...uniqueRow, userId: accountId }]);
  });

  it("issues the guest's certificates when the account has Plus", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await Promise.all([
      createCertificate({ key: "es:A1", userId: guestId }),
      subscriptionFixture({ provider: "stripe", referenceId: accountId, userId: accountId }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.certificates.findMany({ columns: { issuedAt: true }, where: { userId: accountId } }),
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

    await db
      .insert(tables.usageRecords)
      .values({
        countedAt: null,
        generated: true,
        kind: "lessonStart",
        targetId: shared,
        userId: accountId,
      });

    await db
      .insert(tables.usageRecords)
      .values(
        [shared, unique].map((targetId) => ({
          countedAt: OLDER,
          kind: "lessonStart" as const,
          targetId,
          userId: guestId,
        })),
      );

    await db.transaction((transaction) =>
      moveKeyedRows({ guestUserId: guestId, transaction, userId: accountId }),
    );

    const rows = await db.query.usageRecords.findMany({
      where: { kind: "lessonStart", userId: accountId },
    });

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.countedAt)).toStrictEqual([OLDER, OLDER]);

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, guestId)),
    ).resolves.toBe(0);
  });
});

describe("guest company linking", () => {
  it("joins both sides' ties to a company, keeping what each agreed to and the goal the guest was on", async () => {
    const [accountId, guestId, shared, onlyGuest] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
      db
        .insert(tables.organizations)
        .values({ name: "Papertrail", slug: `test-${randomUUID()}` })
        .returning()
        .then(foundRow),
      db
        .insert(tables.organizations)
        .values({ name: "Harbor", slug: `test-${randomUUID()}` })
        .returning()
        .then(foundRow),
    ]);

    const goal = foundRow(
      await db
        .insert(tables.goals)
        .values({
          displayName: "Late invoices",
          kind: "learn",
          language: "en",
          organizationId: shared.id,
          prompt: "My customers pay late",
          subjectIsDiscipline: false,
          title: "Late invoices",
          userId: guestId,
        })
        .returning(),
    );

    await db.insert(tables.brandPeople).values([
      { consentedAt: OLDER, organizationId: shared.id, userId: accountId },
      { currentGoalId: goal.id, organizationId: shared.id, userId: guestId },
    ]);

    await db.insert(tables.follows).values([
      { followedAt: OLDER, organizationId: shared.id, seenAt: null, userId: accountId },
      { followedAt: NEWER, organizationId: shared.id, seenAt: NEWER, userId: guestId },
      { followedAt: OLDER, organizationId: onlyGuest.id, seenAt: OLDER, userId: guestId },
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const people = await db.query.brandPeople.findMany({
      columns: { consentedAt: true, currentGoalId: true, organizationId: true },
      where: { userId: accountId },
    });

    expect(people).toStrictEqual([
      { consentedAt: OLDER, currentGoalId: goal.id, organizationId: shared.id },
    ]);

    const follows = await db.query.follows.findMany({
      columns: { followedAt: true, organizationId: true, seenAt: true },
      where: { userId: accountId },
    });

    expect(new Map(follows.map((follow) => [follow.organizationId, follow]))).toStrictEqual(
      new Map([
        [shared.id, { followedAt: OLDER, organizationId: shared.id, seenAt: NEWER }],
        [onlyGuest.id, { followedAt: OLDER, organizationId: onlyGuest.id, seenAt: OLDER }],
      ]),
    );
  });
});
