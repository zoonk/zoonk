import { type ProfileQuestion, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

async function answer(
  userId: string,
  question: ProfileQuestion,
  outcome: "answered" | "declined" = "answered",
) {
  return db
    .insert(tables.profileAnswers)
    .values({ answeredAt: new Date(), outcome, question, userId, version: 1 })
    .returning()
    .then(foundRow);
}

async function fact(userId: string, question: ProfileQuestion, statement: string) {
  return db
    .insert(tables.memoryFacts)
    .values({
      category: "context",
      origin: "said",
      profileAnswer: { favorites: [], picks: ["anime"] },
      sourceRef: { id: question, kind: "profile" },
      statement,
      userId,
    })
    .returning()
    .then(foundRow);
}

async function learners() {
  const [userId, guestUserId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
  ]);

  await Promise.all([
    db
      .insert(tables.userLearningProfiles)
      .values({ memoryEnabled: false, soundsEnabled: true, userId }),
    db.insert(tables.userLearningProfiles).values({ soundsEnabled: false, userId: guestUserId }),
    db
      .insert(tables.learnerSayings)
      .values({ source: "settings", text: "Explain things step by step.", userId }),
    db
      .insert(tables.learnerSayings)
      .values({ source: "onboarding", text: "Let me try it first.", userId: guestUserId }),
    answer(guestUserId, "learningSupport"),
  ]);

  return { guestUserId, userId };
}

describe("guest profile linking", () => {
  it("keeps the account's settings and joins the guest's sayings to its own", async () => {
    const { userId, guestUserId } = await learners();
    await answer(userId, "learningSupport", "answered");
    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
    ).resolves.toMatchObject({ memoryEnabled: false, soundsEnabled: true });

    await expect(
      db.query.learnerSayings.findMany({
        columns: { text: true },
        orderBy: { text: "asc" },
        where: { userId },
      }),
    ).resolves.toStrictEqual([
      { text: "Explain things step by step." },
      { text: "Let me try it first." },
    ]);
  });

  it.each([
    { account: "answered", expected: "masculine", profileRow: true },
    { account: "declined", expected: null, profileRow: true },
    { account: null, expected: "feminine", profileRow: false },
  ] as const)(
    "keeps the account's address answer or decline, else takes the guest's: $account, profile row $profileRow",
    async ({ account, expected, profileRow }) => {
      const { userId, guestUserId } = await learners();

      await Promise.all([
        profileRow
          ? db
              .update(tables.userLearningProfiles)
              .set({ addressForm: account === "answered" ? "masculine" : null })
              .where(eq(tables.userLearningProfiles.userId, userId))
              .returning()
              .then(foundRow)
          : db
              .delete(tables.userLearningProfiles)
              .where(eq(tables.userLearningProfiles.userId, userId))
              .returning()
              .then(foundRow),
        db
          .update(tables.userLearningProfiles)
          .set({ addressForm: "feminine" })
          .where(eq(tables.userLearningProfiles.userId, guestUserId)),
        answer(guestUserId, "addressForm"),
        ...(account ? [answer(userId, "addressForm", account)] : []),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
      ).resolves.toMatchObject({ addressForm: expected });
    },
  );

  it.each([
    { account: "PT", expected: "PT", guest: "BR", profileRow: true },
    { account: null, expected: "BR", guest: "BR", profileRow: false },
  ] as const)(
    "keeps the account's country, else takes the guest's: $account, guest $guest, profile row $profileRow",
    async ({ account, expected, guest, profileRow }) => {
      const { userId, guestUserId } = await learners();

      await Promise.all([
        profileRow
          ? db
              .update(tables.userLearningProfiles)
              .set({ homeCountry: account })
              .where(eq(tables.userLearningProfiles.userId, userId))
              .returning()
              .then(foundRow)
          : db
              .delete(tables.userLearningProfiles)
              .where(eq(tables.userLearningProfiles.userId, userId))
              .returning()
              .then(foundRow),
        db
          .update(tables.userLearningProfiles)
          .set({ homeCountry: guest })
          .where(eq(tables.userLearningProfiles.userId, guestUserId)),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
      ).resolves.toMatchObject({ homeCountry: expected });
    },
  );

  it.each([
    { account: null, expected: ["Tasy"] },
    { account: [], expected: ["Tasy"] },
    { account: ["Figma"], expected: ["Figma"] },
  ])("preserves suggested tools with account list $account", async ({ account, expected }) => {
    const { userId, guestUserId } = await learners();

    await Promise.all([
      account
        ? db
            .update(tables.userLearningProfiles)
            .set({ suggestedTools: account })
            .where(eq(tables.userLearningProfiles.userId, userId))
            .returning()
            .then(foundRow)
        : db
            .delete(tables.userLearningProfiles)
            .where(eq(tables.userLearningProfiles.userId, userId))
            .returning()
            .then(foundRow),
      db
        .update(tables.userLearningProfiles)
        .set({ suggestedTools: ["Tasy"] })
        .where(eq(tables.userLearningProfiles.userId, guestUserId)),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
    ).resolves.toMatchObject({ suggestedTools: expected });
  });

  it.each(["work"] as const)(
    "keeps the general fallback when the account's %s answer takes precedence",
    async (question) => {
      const { userId, guestUserId } = await learners();

      await Promise.all([
        answer(userId, question),
        answer(guestUserId, question),
        db
          .update(tables.userLearningProfiles)
          .set({ memoryEnabled: true })
          .where(eq(tables.userLearningProfiles.userId, userId)),
        db
          .update(tables.userLearningProfiles)
          .set({ suggestedTools: ["Tasy"] })
          .where(eq(tables.userLearningProfiles.userId, guestUserId)),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        db.query.userLearningProfiles.findFirst({ where: { userId } }).then(foundRow),
      ).resolves.toMatchObject({ suggestedTools: [] });
    },
  );

  it.each(["absent", "pending", "failed"] as const)(
    "keeps the guest's pending suggestions owed when the account's follow-up is %s",
    async (accountAsk) => {
      const [userId, guestUserId] = await Promise.all([
        createLearner({ isAnonymous: false }),
        createLearner({ isAnonymous: true }),
      ]);

      const key = "profile";
      const kind = "suggestProfileTools";
      const requestedAt = new Date("2026-01-01T00:00:00Z");

      const [guest] = await Promise.all([
        db
          .insert(tables.followUps)
          .values({ input: { language: "pt" }, key, kind, requestedAt, userId: guestUserId })
          .returning()
          .then(foundRow),
        accountAsk === "absent"
          ? null
          : db
              .insert(tables.followUps)
              .values({
                failedAt: accountAsk === "failed" ? new Date() : null,
                input: { language: "en" },
                key,
                kind,
                userId,
              })
              .returning()
              .then(foundRow),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        db.query.followUps.findFirst({ where: { key, kind, userId } }).then(foundRow),
      ).resolves.toMatchObject({
        failedAt: null,
        input: { language: accountAsk === "pending" ? "en" : "pt" },
        requestedAt,
        revision: 1,
      });

      await expect(db.$count(tables.followUps, matching.followUps({ kind, userId }))).resolves.toBe(
        1,
      );

      await expect(
        db.$count(tables.followUps, matching.followUps({ id: guest.id, kind })),
      ).resolves.toBe(accountAsk === "absent" ? 1 : 0);
    },
  );

  it("honors an account decline before moving conditions, facts and question rows", async () => {
    const { userId, guestUserId } = await learners();

    await Promise.all([
      answer(userId, "conditions", "declined"),
      answer(userId, "watch"),
      answer(guestUserId, "watch"),
      answer(guestUserId, "play"),
      answer(guestUserId, "conditions"),
      fact(userId, "watch", "Account watches anime"),
      fact(guestUserId, "watch", "Guest watches anime"),
      fact(guestUserId, "play", "Guest plays chess"),
      db.insert(tables.learnerConditions).values({ condition: "adhd", userId: guestUserId }),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(db.query.learnerConditions.findMany({ where: { userId } })).resolves.toStrictEqual(
      [],
    );

    const facts = await db.query.memoryFacts.findMany({
      orderBy: { statement: "asc" },
      where: { userId },
    });

    expect(facts.map((row) => row.statement)).toStrictEqual([
      "Account watches anime",
      "Guest plays chess",
    ]);

    await expect(
      db.query.profileAnswers.findFirst({ where: { question: "play", userId } }).then(foundRow),
    ).resolves.toMatchObject({ outcome: "answered" });
  });

  it("moves the guest's consented conditions whole when the account never answered", async () => {
    const { userId, guestUserId } = await learners();
    await answer(guestUserId, "conditions");

    await db.insert(tables.learnerConditions).values([
      { condition: "adhd", userId: guestUserId },
      { condition: "other", note: "Own words", userId: guestUserId },
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(db.query.learnerConditions.findMany({ where: { userId } })).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ condition: "adhd" }),
        expect.objectContaining({ condition: "other", note: "Own words" }),
      ]),
    );

    await expect(
      db.query.profileAnswers
        .findFirst({ where: { question: "conditions", userId } })
        .then(foundRow),
    ).resolves.toMatchObject({ outcome: "answered" });
  });

  it("moves the guest's profile facts to an account that never answered a question", async () => {
    const [userId, guestUserId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await Promise.all([answer(guestUserId, "watch"), fact(guestUserId, "watch", "Watches anime")]);
    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      db.query.memoryFacts.findMany({ columns: { statement: true }, where: { userId } }),
    ).resolves.toStrictEqual([{ statement: "Watches anime" }]);
  });
});
