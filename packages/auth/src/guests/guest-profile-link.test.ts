import { type ProfileQuestion, countRows, found, prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

async function answer(
  userId: string,
  question: ProfileQuestion,
  outcome: "answered" | "declined" = "answered",
) {
  return prisma.orm.public.ProfileAnswer.create({
    answeredAt: new Date(),
    outcome,
    question,
    userId,
    version: 1,
  });
}

async function fact(userId: string, question: ProfileQuestion, statement: string) {
  return prisma.orm.public.MemoryFact.create({
    category: "context",
    origin: "said",
    profileAnswer: { favorites: [], picks: ["anime"] },
    sourceRef: { id: question, kind: "profile" },
    statement,
    userId,
  });
}

async function learners() {
  const [userId, guestUserId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
  ]);

  await Promise.all([
    prisma.orm.public.UserLearningProfile.create({
      memoryEnabled: false,
      soundsEnabled: true,
      userId,
    }),
    prisma.orm.public.UserLearningProfile.create({ soundsEnabled: false, userId: guestUserId }),
    prisma.orm.public.LearnerSaying.create({
      source: "settings",
      text: "Explain things step by step.",
      userId,
    }),
    prisma.orm.public.LearnerSaying.create({
      source: "onboarding",
      text: "Let me try it first.",
      userId: guestUserId,
    }),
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
      prisma.orm.public.UserLearningProfile.where({ userId }).firstOrThrow(),
    ).resolves.toMatchObject({ memoryEnabled: false, soundsEnabled: true });

    await expect(
      prisma.orm.public.LearnerSaying.where({ userId })
        .orderBy((row) => row.text.asc())
        .select("text")
        .all(),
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
          ? found(
              prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({
                addressForm: account === "answered" ? "masculine" : null,
              }),
            )
          : found(prisma.orm.public.UserLearningProfile.where({ userId }).deleteAll()),
        found(
          prisma.orm.public.UserLearningProfile.where({ userId: guestUserId }).updateAll({
            addressForm: "feminine",
          }),
        ),
        answer(guestUserId, "addressForm"),
        ...(account ? [answer(userId, "addressForm", account)] : []),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        prisma.orm.public.UserLearningProfile.where({ userId }).firstOrThrow(),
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
          ? found(
              prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({
                homeCountry: account,
              }),
            )
          : found(prisma.orm.public.UserLearningProfile.where({ userId }).deleteAll()),
        found(
          prisma.orm.public.UserLearningProfile.where({ userId: guestUserId }).updateAll({
            homeCountry: guest,
          }),
        ),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        prisma.orm.public.UserLearningProfile.where({ userId }).firstOrThrow(),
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
        ? found(
            prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({
              suggestedTools: account,
            }),
          )
        : found(prisma.orm.public.UserLearningProfile.where({ userId }).deleteAll()),
      found(
        prisma.orm.public.UserLearningProfile.where({ userId: guestUserId }).updateAll({
          suggestedTools: ["Tasy"],
        }),
      ),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(
      prisma.orm.public.UserLearningProfile.where({ userId }).firstOrThrow(),
    ).resolves.toMatchObject({ suggestedTools: expected });
  });

  it.each(["work"] as const)(
    "keeps the general fallback when the account's %s answer takes precedence",
    async (question) => {
      const { userId, guestUserId } = await learners();

      await Promise.all([
        answer(userId, question),
        answer(guestUserId, question),
        found(
          prisma.orm.public.UserLearningProfile.where({ userId }).updateAll({
            memoryEnabled: true,
          }),
        ),
        found(
          prisma.orm.public.UserLearningProfile.where({ userId: guestUserId }).updateAll({
            suggestedTools: ["Tasy"],
          }),
        ),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        prisma.orm.public.UserLearningProfile.where({ userId }).firstOrThrow(),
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
        prisma.orm.public.FollowUp.create({
          input: { language: "pt" },
          key,
          kind,
          requestedAt,
          userId: guestUserId,
        }),
        accountAsk === "absent"
          ? null
          : prisma.orm.public.FollowUp.create({
              failedAt: accountAsk === "failed" ? new Date() : null,
              input: { language: "en" },
              key,
              kind,
              userId,
            }),
      ]);

      await linkGuestAccount({ account: { id: userId }, guestUserId });

      await expect(
        prisma.orm.public.FollowUp.where({ key, kind, userId }).firstOrThrow(),
      ).resolves.toMatchObject({
        failedAt: null,
        input: { language: accountAsk === "pending" ? "en" : "pt" },
        requestedAt,
        revision: 1,
      });

      await expect(countRows(prisma.orm.public.FollowUp.where({ kind, userId }))).resolves.toBe(1);

      await expect(
        countRows(prisma.orm.public.FollowUp.where({ id: guest.id, kind })),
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
      prisma.orm.public.LearnerCondition.create({ condition: "adhd", userId: guestUserId }),
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(prisma.orm.public.LearnerCondition.where({ userId }).all()).resolves.toStrictEqual(
      [],
    );

    const facts = await prisma.orm.public.MemoryFact.where({ userId })
      .orderBy((row) => row.statement.asc())
      .all();

    expect(facts.map((row) => row.statement)).toStrictEqual([
      "Account watches anime",
      "Guest plays chess",
    ]);

    await expect(
      prisma.orm.public.ProfileAnswer.where({ question: "play", userId }).firstOrThrow(),
    ).resolves.toMatchObject({ outcome: "answered" });
  });

  it("moves the guest's consented conditions whole when the account never answered", async () => {
    const { userId, guestUserId } = await learners();
    await answer(guestUserId, "conditions");

    await prisma.orm.public.LearnerCondition.createAndCount([
      { condition: "adhd", userId: guestUserId },
      { condition: "other", note: "Own words", userId: guestUserId },
    ]);

    await linkGuestAccount({ account: { id: userId }, guestUserId });

    await expect(prisma.orm.public.LearnerCondition.where({ userId }).all()).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ condition: "adhd" }),
        expect.objectContaining({ condition: "other", note: "Own words" }),
      ]),
    );

    await expect(
      prisma.orm.public.ProfileAnswer.where({ question: "conditions", userId }).firstOrThrow(),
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
      prisma.orm.public.MemoryFact.where({ userId }).select("statement").all(),
    ).resolves.toStrictEqual([{ statement: "Watches anime" }]);
  });
});
