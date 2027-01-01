import { randomUUID } from "node:crypto";
import { authorizeSite, siteLoginState } from "@zoonk/auth/site-login";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { MAIN_URL } from "@zoonk/utils/url";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { toCookieHeaders } from "../../../../auth/src/_test-utils/cookie-headers";
import { auth } from "../../../../auth/src/testing";
import { findLiveSite } from "./get-site";
import { SITE_COOKIE } from "./request";
import { completeSiteSignIn, siteGuest } from "./sign-in";
import { findOwnDomainLoginUrl } from "./sign-in-company";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));
vi.unmock("../../users/get-session");

async function companyWithDomain() {
  const { organization } = await brandSiteFixture();
  const organizationId = organization.id;
  const hostname = `learn.${randomUUID()}.example`;

  await Promise.all([
    db
      .insert(tables.siteDomains)
      .values({ challenge: randomUUID(), hostname, organizationId, verifiedAt: new Date() }),
    subscriptionFixture({ periodStart: new Date(), plan: "brand", referenceId: organizationId }),
  ]);

  const site = await findLiveSite(hostname);

  if (!site?.client) {
    throw new Error("Expected a live site on the company's own address");
  }

  return { client: site.client, hostname, organizationId };
}

async function signUp() {
  const { headers: sent, response } = await auth.api.signUpEmail({
    body: { email: `${randomUUID()}@example.test`, name: "Ana", password: randomUUID() },
    returnHeaders: true,
  });

  return { headers: toCookieHeaders(sent), userId: response.user.id };
}

/** A code from the sign-in provider itself, as anyone who knew the site's client could get. */
async function askProvider({
  client,
  person,
}: {
  client: Awaited<ReturnType<typeof companyWithDomain>>["client"];
  person: Awaited<ReturnType<typeof signUp>>;
}) {
  const { challenge, state, verifier } = siteLoginState();
  const code = await authorizeSite({ challenge, headers: person.headers, site: client, state });

  if (!code) {
    throw new Error("Expected an authorization code");
  }

  return { code, verifier };
}

function visit(hostname: string, token?: string) {
  vi.mocked(headers).mockResolvedValue(
    new Headers({ host: hostname, ...(token && { cookie: `${SITE_COOKIE}=${token}` }) }),
  );
}

/** Where Zoonk's login sends someone back to after signing in for a company at `host`. */
function loginFrom(host: string) {
  const next = new URLSearchParams({ challenge: "c", host, next: "/plan", state: "s" });
  const callback = new URL("/auth/callback", MAIN_URL);
  callback.searchParams.set("next", `/api/site-login?${next.toString()}`);
  return callback.toString();
}

describe("Signing in on a company's own address", () => {
  it("makes no login from the provider's own page, only once they agreed on ours", async () => {
    const [{ client, hostname, organizationId }, person] = await Promise.all([
      companyWithDomain(),
      signUp(),
    ]);

    const { userId } = person;
    visit(hostname);

    await expect(completeSiteSignIn(await askProvider({ client, person }))).resolves.toBeNull();

    await expect(
      db.$count(tables.oauthAccessTokens, eq(tables.oauthAccessTokens.userId, userId)),
    ).resolves.toBe(0);

    await db.insert(tables.brandPeople).values({ consentedAt: new Date(), organizationId, userId });

    await expect(completeSiteSignIn(await askProvider({ client, person }))).resolves.toStrictEqual(
      expect.any(String),
    );
  });

  it("starts an old login over on the company's address, and never on one that isn't a company's", async () => {
    const { hostname } = await companyWithDomain();

    await expect(findOwnDomainLoginUrl(loginFrom(hostname))).resolves.toBe(
      `https://${hostname}/login?next=%2Fplan`,
    );

    await expect(findOwnDomainLoginUrl(loginFrom("evil.example"))).resolves.toBeNull();

    await expect(
      findOwnDomainLoginUrl(`${MAIN_URL}/auth/callback?next=%2Fplan`),
    ).resolves.toBeNull();
  });

  it("brings over only what a guest did with that company", async () => {
    const [{ client, hostname, organizationId }, person] = await Promise.all([
      companyWithDomain(),
      signUp(),
    ]);

    const { userId } = person;

    await db.insert(tables.brandPeople).values({ consentedAt: new Date(), organizationId, userId });

    visit(hostname);
    const guest = await siteGuest();

    if (!guest) {
      throw new Error("Expected a guest");
    }

    // The guest's only key opens this one company, so nothing of theirs can come from anywhere else.
    await expect(
      auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${guest.token}` }) }),
    ).resolves.toBeNull();

    const plan = await goalFixture({ organizationId, userId: guest.user.id });

    visit(hostname, guest.token);
    await completeSiteSignIn(await askProvider({ client, person }));

    await expect(db.query.goals.findMany({ where: { userId } })).resolves.toMatchObject([
      { id: plan.id, organizationId },
    ]);
  });
});
