import { db, foundRow, sql, tables } from "@zoonk/db";
import { afterEach, describe, expect, it } from "vitest";
import { createGoal, createLearner } from "./_test-utils/learner-data";
import { registerGuestLinkSink } from "./guest-link-sink";
import { linkGuestAccount } from "./link-guest-account";

/** Only an account has rows here, or a guest's belong to the guest's own sign-in. */
const NOT_MOVED = new Set([
  "accounts",
  "blocks",
  "brand_claim_disputes",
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
  "page_requests",
  "passkeys",
  "past_usernames",
  "profile_links",
  "profile_roles",
  "profile_skills",
  "profiles",
  "projects",
  "reports",
  "sessions",
  "subscriptions",
]);

describe("guest tables", () => {
  afterEach(() => {
    globalThis.zoonkGuestLinkSink = undefined;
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
