import { randomUUID } from "node:crypto";
import { readSiteToken } from "@zoonk/auth/site-login";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockJobPath } from "./_test-utils/company-requests";
import { startBrandPlan } from "./start-brand-plan";
import { startBrandRequest } from "./start-brand-request";
import { startOpeningPlan } from "./start-opening-plan";

vi.unmock("../../users/get-session");

const account = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth/session-reader", () => ({ sessionReader: { api: { getSession: account } } }));

vi.mock(import("@zoonk/auth/site-login"), async (importOriginal) => ({
  ...(await importOriginal()),
  readSiteToken: vi.fn(),
}));

const ZOONK = "www.zoonk.com";

function visit(host: string) {
  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: "Bearer site-token", host }));
}

/** A company with a job and a domain of its own, and someone who asked it for help at zoonk.com. */
async function askedCompany({ subscribes = true }: { subscribes?: boolean } = {}) {
  const [{ organization, problem }, user] = await Promise.all([
    brandSiteFixture({ site: { paysJobPrep: true } }),
    userFixture(),
  ]);

  const { id: organizationId, slug: brandSlug } = organization;
  const ownDomain = `learn.${randomUUID()}.example`;
  const session = { createdAt: new Date(), expiresAt: new Date("2099-01-01"), id: randomUUID() };

  await Promise.all([
    db
      .insert(tables.brandDomains)
      .values({
        challenge: randomUUID(),
        hostname: ownDomain,
        organizationId,
        verifiedAt: new Date(),
      }),
    db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: "https://halden.example/apply",
        organizationId,
        slug: "mechanic",
        title: "Mechanic",
      }),
    subscribes &&
      db
        .insert(tables.subscriptions)
        .values({ plan: "brand", referenceId: organizationId, status: "active" })
        .returning()
        .then(foundRow),
  ]);

  account.mockResolvedValue({ session, user });
  vi.mocked(readSiteToken).mockResolvedValue({ session, user });
  visit(ZOONK);

  const asked = await startBrandRequest({
    brandSlug,
    input: { language: "en", problemId: problem.id },
  });

  if (!("request" in asked)) {
    throw new Error(`The request didn't start: ${asked.status}`);
  }

  const requestId = asked.request.id;

  return {
    address: `${brandSlug}.zoonk.app`,
    brandSlug,
    ownDomain,
    readConsent: () =>
      db.query.brandPeople
        .findFirst({ where: { organizationId, userId: user.id } })
        .then((person) => person?.consentedAt ?? null),
    starts: {
      job: (agreed?: boolean) =>
        startOpeningPlan({ agreed, brandSlug, language: "en", openingSlug: "mechanic" }),
      request: (agreed?: boolean) => startBrandPlan({ agreed, requestId }),
    },
  };
}

describe("Accepting what a company sees while starting a plan", () => {
  beforeEach(() => mockJobPath());

  it.each(["job", "request"] as const)("saves a yes given to Zoonk with a %s", async (kind) => {
    const { brandSlug, readConsent, starts } = await askedCompany();

    await expect(starts[kind]()).resolves.toStrictEqual({ brandSlug, status: "consentNeeded" });
    await expect(starts[kind](false)).resolves.toMatchObject({ status: "consentNeeded" });
    await expect(readConsent()).resolves.toBeNull();
    await expect(starts[kind](true)).resolves.toMatchObject({ status: "created" });

    const consentedAt = await readConsent();

    expect(consentedAt).toBeInstanceOf(Date);
    await expect(starts[kind](true)).resolves.toMatchObject({ status: "existing" });
    await expect(readConsent()).resolves.toStrictEqual(consentedAt);
  });

  it.each(["job", "request"] as const)(
    "never takes a yes for a %s from the company's address or its own domain",
    async (kind) => {
      const { address, ownDomain, readConsent, starts } = await askedCompany();

      visit(address);
      const atAddress = await starts[kind](true);
      visit(ownDomain);
      const atDomain = await starts[kind](true);
      const unsent = await starts[kind]();

      expect([atAddress, atDomain]).toStrictEqual([unsent, unsent]);
      expect(unsent).toStrictEqual({ status: "unauthorized" });
      await expect(readConsent()).resolves.toBeNull();

      // Once they said yes to Zoonk, the same request goes through at both.
      visit(ZOONK);
      await starts[kind](true);
      visit(address);

      await expect(starts[kind]()).resolves.toMatchObject({ status: "existing" });

      visit(ownDomain);

      await expect(starts[kind]()).resolves.toMatchObject({ status: "existing" });
    },
  );

  it("saves none where nothing is asked: a company that doesn't subscribe sees nobody", async () => {
    const { address, readConsent, starts } = await askedCompany({ subscribes: false });

    await expect(starts.request(true)).resolves.toMatchObject({ status: "created" });

    visit(address);

    await expect(starts.request(true)).resolves.toMatchObject({ status: "existing" });
    await expect(readConsent()).resolves.toBeNull();
  });
});
