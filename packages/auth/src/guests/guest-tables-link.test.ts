import { db, foundRow, sql, tables } from "@zoonk/db";
import { afterEach, describe, expect, it } from "vitest";
import { createGoal, createLearner } from "./_test-utils/learner-data";
import { registerGuestLinkSink } from "./guest-link-sink";
import { linkGuestAccount } from "./link-guest-account";

/**
 * Only an account has rows here, or a guest's belong to the guest's own sign-in. Whoever tries a practice on Zoonk for
 * Teams is a guest made for that visit alone, and opening their company brings it there.
 */
const NOT_MOVED = new Set([
  "accounts",
  "brand_attachments",
  "brand_claim_disputes",
  "brand_draft_asks",
  "brand_finishes",
  "brand_handover_agreements",
  "brand_handover_people",
  "content_fixes",
  "instrument_waitlist_entries",
  "interests",
  "invitations",
  "members",
  "newsletter_subscribers",
  "oauth_access_tokens",
  "oauth_clients",
  "oauth_consents",
  "oauth_refresh_tokens",
  "page_checks",
  "page_requests",
  "passkeys",
  "school_logins",
  "past_usernames",
  "practice_lines",
  "practice_runs",
  "profile_links",
  "profile_roles",
  "profile_skills",
  "profiles",
  "projects",
  "sessions",
  "site_domains",
  "subscriptions",
  "teams_own_answers",
  "teams_own_parts",
  "teams_saved_lessons",
]);

describe("guest tables", () => {
  afterEach(() => {
    globalThis.zoonkGuestLinkSink = undefined;
  });

  it("keeps the account's open sitting on a clash and moves the guest's other sittings with their clocks", async () => {
    const account = await createLearner({ isAnonymous: false });
    const guest = await createLearner({ isAnonymous: true });
    const startedAt = new Date();
    const dueAt = new Date(startedAt.getTime() + 45 * 60_000);

    const shared = {
      asked: 16,
      dueAt,
      key: "es:A2",
      kind: "languageLevel" as const,
      language: "en",
      level: "A2",
      minutes: 45,
      questions: [],
      startedAt,
      targetLanguage: "es",
    };

    const conversation = foundRow(
      await db
        .insert(tables.languageConversations)
        .values({
          kind: "practice",
          language: "en",
          level: "A2",
          minutes: 2,
          scenario: {},
          targetLanguage: "es",
          titleSnapshot: "Talk",
          userId: guest,
        })
        .returning(),
    );

    const [open, clash, done, other] = await db
      .insert(tables.skillTests)
      .values([
        { ...shared, userId: account },
        { ...shared, conversationId: conversation.id, userId: guest },
        { ...shared, finishedAt: startedAt, passed: false, userId: guest },
        { ...shared, key: "es:B1", level: "B1", userId: guest },
      ])
      .returning();

    await db
      .insert(tables.attempts)
      .values(
        [foundRow(clash), foundRow(other)].map(({ id }) => ({
          answer: { dontKnow: true },
          durationMs: 100,
          focusTestId: id,
          fromLesson: false,
          hour: 12,
          isCorrect: false,
          isPlacement: true,
          localDate: startedAt,
          userId: guest,
        })),
      );

    await linkGuestAccount({ account: { id: account }, guestUserId: guest });
    const moved = await db.query.skillTests.findMany({ where: { userId: account } });

    expect(moved).toHaveLength(3);

    expect(moved).toStrictEqual(
      expect.arrayContaining([open, { ...done, userId: account }, { ...other, userId: account }]),
    );

    await expect(
      db.query.attempts.findMany({ columns: { focusTestId: true }, where: { userId: account } }),
    ).resolves.toStrictEqual([{ focusTestId: foundRow(other).id }]);

    await expect(
      db.query.languageConversations.findFirst({ where: { id: conversation.id } }),
    ).resolves.toBeUndefined();
  });

  it("writes every learner's table before the guest is deleted, so a new one isn't lost at sign-up", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await Promise.all([
      createGoal(guestId),
      db.insert(tables.onboardingMissions).values({ userId: guestId }),
      db
        .insert(tables.courses)
        .values({
          description: "A private course",
          language: "en",
          normalizedTitle: "private course",
          slug: "private-course",
          title: "Private course",
          userId: guestId,
        })
        .returning()
        .then(foundRow),
    ]);

    const written = new Set<string>();

    // Runs in the link's transaction once every move is done, while it still locks each table it wrote.
    registerGuestLinkSink(async () => async (transaction) => {
      const { rows } = await transaction.execute<{ name: string }>(sql`
        SELECT relation::regclass::text AS name FROM pg_locks
        WHERE pid = pg_backend_pid() AND locktype = 'relation' AND mode = 'RowExclusiveLock'
      `);

      for (const { name } of rows) {
        written.add(name);
      }

      return false;
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const { rows } = await db.execute<{ name: string }>(sql`
      SELECT DISTINCT conrelid::regclass::text AS name FROM pg_constraint
      WHERE contype = 'f' AND confrelid = 'users'::regclass
    `);

    const left = rows.map(({ name }) => name).filter((name) => !written.has(name));

    expect(left.toSorted()).toStrictEqual([...NOT_MOVED].toSorted());
  });
});
