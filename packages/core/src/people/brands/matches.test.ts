import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getBrandProfile } from "../../brands/directory/get-brand-profile";
import { type RoleInput } from "../profile/inputs";
import { addPageRole, savePageRole } from "../profile/roles";
import { finishLookup, takeLookup } from "./matches";
import { saveWebsite } from "./website";

vi.mock("../../follow-ups/follow-up-starter", () => ({ startFollowUps: vi.fn() }));

function job(placeName: string): RoleInput {
  return {
    ended: null,
    isCurrent: true,
    kind: "work",
    line: null,
    organizationId: null,
    placeName,
    started: null,
    title: "Designer",
  };
}

async function add(userId: string, placeName: string) {
  mockSession(userId);
  const id = randomUUID();
  await addPageRole({ ...job(placeName), id });
  const role = await db.query.profileRoles.findFirst({ where: { id } }).then(foundRow);

  if (!role.lookupKey) {
    throw new Error("No lookup");
  }

  return { id, key: role.lookupKey, runId: randomUUID(), userId };
}

const read = (id: string) => db.query.profileRoles.findFirst({ where: { id } }).then(foundRow);

describe(takeLookup, () => {
  it("shares one search, links only unchanged jobs and never undoes a person's correction", async () => {
    const [one, two, third, chosen] = await Promise.all([
      userFixture(),
      userFixture(),
      userFixture(),
      brandFixture(),
    ]);

    const name = `Harbor ${randomUUID()}`;
    const first = await add(one.id, name);
    const second = await add(two.id, name.toUpperCase());
    const admitted = await Promise.all([takeLookup(first), takeLookup(second)]);

    expect(admitted.filter(Boolean)).toHaveLength(1);

    const owner = admitted[0] ? first : second;
    const domain = `harbor-${randomUUID()}.com`;
    const line = "A place to study design.";

    const organizationId = await saveWebsite({
      descriptions: [{ language: "en", line, name: "Harbor School" }],
      site: {
        domain,
        linked: [],
        links: ["https://www.instagram.com/harbor"],
        pages: "Harbor School",
        siteName: null,
        url: `https://${domain}/`,
      },
    });

    expect(organizationId).toBeTruthy();

    mockSession(two.id);
    await savePageRole({ id: second.id, input: job("A different employer") });
    await finishLookup({ ...owner, organizationId });

    await expect(read(first.id)).resolves.toMatchObject({ organizationId, placeName: name });
    await expect(read(second.id)).resolves.toMatchObject({ organizationId: null });

    const brand = await db.query.organizations.findFirst({ where: { domain } }).then(foundRow);

    await expect(getBrandProfile({ brandSlug: brand.slug, language: "en" })).resolves.toMatchObject(
      {
        isClaimed: false,
        line,
        links: ["https://www.instagram.com/harbor"],
        name: "Harbor School",
      },
    );

    const cached = await add(third.id, name);

    await expect(takeLookup(cached)).resolves.toBe(false);
    await expect(read(cached.id)).resolves.toMatchObject({ organizationId });

    mockSession(one.id);
    await savePageRole({ id: first.id, input: job(name) });
    await savePageRole({ id: first.id, input: { ...job(name), title: "Lead designer" } });
    await finishLookup({ ...owner, organizationId: chosen.id });

    await expect(read(first.id)).resolves.toMatchObject({
      lookupKey: null,
      organizationId: null,
      placeName: name,
    });
  });

  it("remembers an ambiguous answer but never treats a failed search as one", async () => {
    const name = randomUUID();
    const { id } = await userFixture();
    const first = await add(id, name);

    await expect(takeLookup(first)).resolves.toBe(true);

    await finishLookup({ ...first, failed: true, organizationId: null });

    await expect(read(first.id)).resolves.toMatchObject({ lookupKey: null, organizationId: null });

    const next = await add(id, name);

    await expect(takeLookup(next)).resolves.toBe(true);

    await finishLookup({ ...next, organizationId: null });

    const last = await add(id, name);

    await expect(takeLookup(last)).resolves.toBe(false);
    await expect(read(last.id)).resolves.toMatchObject({ lookupKey: null, organizationId: null });
  });

  it("lets one later run replace a stalled search and ignores the old answer", async () => {
    const [one, two, three, brand] = await Promise.all([
      userFixture(),
      userFixture(),
      userFixture(),
      brandFixture(),
    ]);

    const name = randomUUID();
    const first = await add(one.id, name);
    await takeLookup(first);

    await db
      .update(tables.brandLookups)
      .set({ startedAt: new Date(0) })
      .where(eq(tables.brandLookups.key, first.key));

    const next = await add(two.id, name);
    const other = await add(three.id, name);
    const taken = await Promise.all([takeLookup(next), takeLookup(other)]);

    expect(taken.filter(Boolean)).toHaveLength(1);

    await finishLookup({ ...first, organizationId: null });
    await finishLookup({ ...(taken[0] ? next : other), organizationId: brand.id });

    await expect(read(first.id)).resolves.toMatchObject({
      lookupKey: null,
      organizationId: brand.id,
    });
  });

  it("admits the last search only once, even when two new places race", async () => {
    const { id } = await userFixture();
    const first = await add(id, randomUUID());
    const second = await add(id, randomUUID());
    const counts = { brandLookupDay: new Date().toISOString().slice(0, 10), brandLookups: 19 };

    await db
      .insert(tables.profiles)
      .values({ ...counts, userId: id })
      .onConflictDoUpdate({ set: counts, target: tables.profiles.userId });

    const admitted = await Promise.all([takeLookup(first), takeLookup(second)]);

    expect(admitted.filter(Boolean)).toHaveLength(1);

    const winner = admitted[0] ? first : second;
    await finishLookup({ ...winner, organizationId: null });
    await db.delete(tables.profileRoles).where(eq(tables.profileRoles.userId, id));

    await expect(takeLookup(await add(id, randomUUID()))).resolves.toBe(false);
  });
});
