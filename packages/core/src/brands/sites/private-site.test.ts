import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { getLearnerSession } from "../../users/get-session";
import { getBrandProfile } from "../directory/get-brand-profile";
import { listPublicBrands } from "../directory/list-brands";
import { getBrandOpening, listBrandOpenings } from "../openings/get-openings";
import { findPrivatePage } from "../pages/preview";
import { findOpenBrandSite } from "../problems/_utils/open-brand-site";
import { getBrandDashboard } from "./get-dashboard";
import { getRequestSite, getRequestTeamSite } from "./get-site";
import { getVisitedSite } from "./get-visited-site";
import { PREVIEW_COOKIE } from "./request";
import { getSignInSite } from "./sign-in";
import { getSignInCompany } from "./sign-in-company";

vi.unmock("../../users/get-session");

const account = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth", () => ({ auth: { api: { getSession: account } } }));

const language = "en";

/** A company that proved its page is its own and hasn't gone live, with everything a live one shows. */
async function privateCompany(state: "draft" | "found") {
  const world = await brandSiteFixture({ site: { state } });
  const { id: organizationId, slug } = world.organization;

  const [opening] = await Promise.all([
    prisma.brandOpening.create({
      data: {
        applyUrl: "https://jobs.example/baker",
        organizationId,
        slug: `baker-${randomUUID()}`,
        title: "Baker",
      },
    }),
    // One Zoonk wrote about its product earlier, which lists the brand on its own.
    courseFixture({ isPublished: true, language, organizationId }),
    prisma.subscription.create({
      data: { plan: "brand", referenceId: organizationId, status: "active" },
    }),
  ]);

  return { ...world, host: `${slug}.zoonk.app`, opening, organizationId, slug };
}

function visitAs(
  user: { id: string },
  headersSent: Record<string, string>,
  sessionId: string = randomUUID(),
) {
  account.mockResolvedValue({
    session: { id: sessionId },
    user: { ...user, banned: false, isAnonymous: false },
  });

  vi.mocked(headers).mockResolvedValue(new Headers(headersSent));
}

describe("a company that hasn't gone live", () => {
  it.each(["draft", "found"] as const)(
    "isn't there for anyone outside its team while %s, with its old private link too",
    async (state) => {
      const [company, stranger] = await Promise.all([privateCompany(state), userFixture()]);
      const { host, opening, organizationId, site, slug } = company;

      visitAs(stranger, { cookie: `${PREVIEW_COOKIE}=${site.previewKey}`, host });

      await expect(getRequestSite()).resolves.toBeNull();
      await expect(getVisitedSite()).resolves.toBeNull();
      await expect(getLearnerSession()).resolves.toBeNull();
      await expect(findPrivatePage(site.previewKey)).resolves.toBeNull();
      await expect(getSignInCompany(`https://${host}/`)).resolves.toBeNull();
      await expect(getBrandProfile({ brandSlug: slug, language })).resolves.toBeNull();
      await expect(listBrandOpenings(slug)).resolves.toBeNull();

      await expect(
        getBrandOpening({ brandSlug: slug, language, openingSlug: opening.slug }),
      ).resolves.toBeNull();

      const brands = await listPublicBrands({ language });

      expect(brands.map(({ id }) => id)).not.toContain(organizationId);
    },
  );

  it("answers nobody's problem, not even from zoonk.com", async () => {
    const [{ slug }, stranger] = await Promise.all([privateCompany("draft"), userFixture()]);

    visitAs(stranger, { host: "www.zoonk.com" });
    const session = await getLearnerSession();

    if (!session) {
      throw new Error("Expected a session on zoonk.com");
    }

    await expect(findOpenBrandSite({ brandSlug: slug, session })).resolves.toBeNull();
  });

  it("answers nobody at its own domain, not even with a login made there", async () => {
    const [{ organizationId }, stranger] = await Promise.all([
      privateCompany("draft"),
      userFixture(),
    ]);

    const host = `learn-${randomUUID()}.example.com`;

    await prisma.brandDomain.create({
      data: { challenge: "test", hostname: host, organizationId, verifiedAt: new Date() },
    });

    visitAs(stranger, { authorization: "Bearer anything", host });

    await expect(getRequestSite()).resolves.toBeNull();
    await expect(getRequestTeamSite()).resolves.toBeNull();
    await expect(getSignInSite()).resolves.toBeNull();
    await expect(getLearnerSession()).resolves.toBeNull();

    // The same address works once it's live, so it was refused for being private.
    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });

    await expect(getSignInSite()).resolves.toMatchObject({ custom: true, organizationId });
  });

  it("opens its academy and dashboard for its own team, on the page everyone gets later", async () => {
    const { host, organizationId, owner, slug } = await privateCompany("draft");

    // The dashboard reads the login itself, so it has to be a stored one.
    const session = await prisma.session.create({
      data: { expiresAt: new Date(Date.now() + MS_PER_DAY), token: randomUUID(), userId: owner.id },
    });

    visitAs(owner, { host }, session.id);

    await expect(getRequestTeamSite()).resolves.toMatchObject({ claimed: true, state: "draft" });

    await expect(getBrandDashboard()).resolves.toMatchObject({
      company: { id: organizationId },
      status: "ready",
    });

    await expect(getVisitedSite()).resolves.toMatchObject({ organizationId });
    await expect(getRequestSite()).resolves.toBeNull();

    // Its courses start as a customer's do, who says yes to what a company that pays sees.
    await prisma.brandPerson.create({
      data: { consentedAt: new Date(), organizationId, userId: owner.id },
    });

    const here = await getLearnerSession();

    if (!here) {
      throw new Error("Expected a session at the company's address");
    }

    await expect(findOpenBrandSite({ brandSlug: slug, session: here })).resolves.toMatchObject({
      organizationId,
    });
  });

  it("is there for everyone once it's live", async () => {
    const [{ host, organizationId, slug }, stranger] = await Promise.all([
      privateCompany("draft"),
      userFixture(),
    ]);

    await prisma.brandSite.update({ data: { state: "ready" }, where: { organizationId } });
    visitAs(stranger, { host });

    await expect(getRequestSite()).resolves.toMatchObject({ claimed: true, slug });
    await expect(getBrandProfile({ brandSlug: slug, language })).resolves.toMatchObject({ slug });
  });
});
