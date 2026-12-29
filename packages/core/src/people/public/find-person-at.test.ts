import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { toPersonHost } from "../addresses/person-addresses";
import { findPersonAt } from "./find-person-at";

function hostOf(username: string): string {
  return toPersonHost(username) ?? "";
}

async function subscriberFixture() {
  const person = await personFixture();
  const subscription = await subscriptionFixture({ referenceId: person.id });
  return { ...person, host: hostOf(person.username), subscription };
}

describe(findPersonAt, () => {
  it("opens a subscriber's page, and leads to zoonk.com once they stop paying", async () => {
    const { host, subscription, username } = await subscriberFixture();

    await expect(findPersonAt(host)).resolves.toMatchObject({
      person: { addresses: { site: { label: host } }, username },
      status: "here",
    });

    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.id, subscription.id));

    await expect(findPersonAt(host)).resolves.toMatchObject({
      status: "moved",
      url: expect.stringMatching(new RegExp(`/@${username}$`, "u")) as string,
    });
  });

  it("shows nothing of a page that's private, taken down or its owner's no more", async () => {
    const [unpublished, removed, banned] = await Promise.all([
      subscriberFixture(),
      subscriberFixture(),
      subscriberFixture(),
    ]);

    await Promise.all([
      db
        .update(tables.profiles)
        .set({ publishedAt: null })
        .where(eq(tables.profiles.userId, unpublished.id)),
      db
        .update(tables.profiles)
        .set({ removedAt: new Date(), removedReason: "other" })
        .where(eq(tables.profiles.userId, removed.id)),
      db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, banned.id)),
    ]);

    await expect(
      Promise.all([unpublished, removed, banned].map(({ host }) => findPersonAt(host))),
    ).resolves.toStrictEqual([null, null, null]);
  });

  it("opens at their own domain only once it's live, which is then their one address", async () => {
    const { host, id } = await subscriberFixture();
    const hostname = `me.${randomUUID()}.com`;

    await db
      .insert(tables.siteDomains)
      .values({ challenge: randomUUID(), hostname, provedAt: new Date(), userId: id });

    await expect(findPersonAt(hostname)).resolves.toBeNull();

    await db
      .update(tables.siteDomains)
      .set({ verifiedAt: new Date() })
      .where(eq(tables.siteDomains.userId, id));

    const [atDomain, atName] = await Promise.all([findPersonAt(hostname), findPersonAt(host)]);

    expect(atDomain).toMatchObject({ person: { addresses: { site: { label: hostname } } } });
    expect(atName).toStrictEqual(atDomain);
  });

  it("leads from a name they left to the one they have, while their page is public", async () => {
    const { host, id } = await subscriberFixture();
    const username = `person_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
    await db.update(tables.users).set({ username }).where(eq(tables.users.id, id));

    await expect(findPersonAt(host)).resolves.toStrictEqual({
      status: "moved",
      url: `https://${hostOf(username)}`,
    });

    await db
      .update(tables.profiles)
      .set({ publishedAt: null })
      .where(eq(tables.profiles.userId, id));

    await expect(findPersonAt(host)).resolves.toBeNull();
  });
});
