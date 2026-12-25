import { randomUUID } from "node:crypto";
import { SITE_SCOPE } from "@zoonk/auth/site-login";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { listSharedCompanies, stopSharingWithCompany } from "./company-sharing";

const agreedAt = new Date("2026-12-01");

type Tie = { consentedAt?: Date; followAgreedAt?: Date; followedAt?: Date };

async function companyFor(userId: string, tie: Tie) {
  const { organization } = await brandSiteFixture({ name: `Harbor Kayaks ${randomUUID()}` });

  await db.insert(tables.brandPeople).values({ ...tie, organizationId: organization.id, userId });

  return organization;
}

/** A login on the company's own address, as its sign-in saves it. */
async function siteLoginFixture({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}) {
  const hostname = `learn.${randomUUID()}.example`;
  const clientId = `site-${randomUUID()}`;

  await Promise.all([
    db
      .insert(tables.brandDomains)
      .values({ challenge: randomUUID(), hostname, organizationId, verifiedAt: new Date() }),
    db.insert(tables.oauthClients).values({ clientId, name: hostname, scopes: [SITE_SCOPE] }),
  ]);

  return db
    .insert(tables.oauthAccessTokens)
    .values({
      clientId,
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      scopes: [SITE_SCOPE],
      token: randomUUID(),
      userId,
    })
    .returning()
    .then(foundRow);
}

describe("sharing with companies", () => {
  it("lists every company they agreed to share with, whether it pays or not, and no other", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);

    const [learned, followed] = await Promise.all([
      companyFor(user.id, { consentedAt: agreedAt }),
      companyFor(user.id, { followAgreedAt: agreedAt, followedAt: agreedAt }),
      companyFor(user.id, { followedAt: agreedAt }),
      companyFor(other.id, { consentedAt: agreedAt }),
    ]);

    mockSession(user.id);

    const shared = await listSharedCompanies();
    const ids = "companies" in shared ? shared.companies.map(({ id }) => id) : [];

    expect(ids.toSorted()).toStrictEqual([learned.id, followed.id].toSorted());
  });

  it("takes back everything agreed with one company, logs them out of its address and keeps their plan", async () => {
    const [user, other] = await Promise.all([userFixture(), userFixture()]);
    const tie = { consentedAt: agreedAt, followAgreedAt: agreedAt, followedAt: agreedAt };

    const [stopped, kept] = await Promise.all([companyFor(user.id, tie), companyFor(user.id, tie)]);

    const [goal, login, keptLogin] = await Promise.all([
      goalFixture({ organizationId: stopped.id, userId: user.id }),
      siteLoginFixture({ organizationId: stopped.id, userId: user.id }),
      siteLoginFixture({ organizationId: kept.id, userId: user.id }),
      db
        .insert(tables.brandPeople)
        .values({ ...tie, organizationId: stopped.id, userId: other.id })
        .returning()
        .then(foundRow),
    ]);

    mockSession(user.id);

    await stopSharingWithCompany({ brandId: stopped.id });

    await expect(listSharedCompanies()).resolves.toMatchObject({ companies: [{ id: kept.id }] });

    const [person, untouched, logins, plan] = await Promise.all([
      db.query.brandPeople.findFirst({ where: { organizationId: stopped.id, userId: user.id } }),
      db.query.brandPeople.findFirst({ where: { organizationId: stopped.id, userId: other.id } }),
      db.query.oauthAccessTokens.findMany({ where: { id: { in: [login.id, keptLogin.id] } } }),
      db.query.goals.findFirst({ where: { id: goal.id } }),
    ]);

    expect(person).toMatchObject({ consentedAt: null, followAgreedAt: null, followedAt: null });
    expect(untouched).toMatchObject(tie);
    expect(logins.map(({ id }) => id)).toStrictEqual([keptLogin.id]);
    expect(plan).toMatchObject({ organizationId: stopped.id, status: goal.status });
  });
});
