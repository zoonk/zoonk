import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { pressAsOwner } from "../../_test-utils/brand-member";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { countOnceToday } from "../_utils/daily-count";
import { findLiveSite } from "../sites/get-site";
import { listBrandPages } from "./manage";
import { requestBrandPage, requestProspectPages } from "./request-page";
import { listOwedBrandPages } from "./resume-page";
import { startPages } from "./start-pages";

vi.mock("./start-pages", () => ({ startPages: vi.fn() }));

vi.mock("../../entitlements/_utils/guest-spend-budget", () => ({
  claimGuestSpend: vi.fn(async () => true),
}));

// Every file's pages share the day's real count, so only its answer is played here.
vi.mock("../_utils/daily-count", () => ({ countOnceToday: vi.fn(async () => true) }));

const newDomain = () => `moss${randomUUID()}.com`;

async function organizationIdOf(domain: string) {
  const { id } = foundRow(await db.query.organizations.findFirst({ where: { domain } }));
  return id;
}

/** Ages the page past Drizzle's own `updatedAt`. */
async function lastTouched(organizationId: string, ago: number) {
  const updatedAt = new Date(Date.now() - ago);

  await db.execute(
    sql`UPDATE brand_sites SET updated_at = ${updatedAt} WHERE organization_id = ${organizationId}::uuid`,
  );
}

describe("Asking for company pages", () => {
  it("makes fifty prospects' pages with one passkey, once each", async () => {
    const domains = Array.from({ length: 48 }, newDomain);
    const websites = [...domains, `https://www.${domains[0]}/about`, "http://127.0.0.1"];

    await expect(requestProspectPages({ locale: "en", websites })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const { key } = await signInStaffWithPasskey();

    const result = await withApproval(key, (approval) =>
      requestProspectPages({ approval, locale: "en", websites }),
    );

    if (result.status !== "accepted") {
      throw new Error(result.status);
    }

    expect(result.pages.filter((page) => page.status !== "accepted")).toStrictEqual([
      { status: "invalid", website: "http://127.0.0.1" },
    ]);

    await expect(
      db.$count(tables.organizations, matching.organizations({ domain: { in: [...domains] } })),
    ).resolves.toBe(48);

    expect(startPages).toHaveBeenCalledOnce();

    await expect(
      listBrandPages({ limit: 5, offset: 0, search: domains[0] }),
    ).resolves.toMatchObject({
      pages: [{ link: expect.stringContaining("/open/"), state: "reading" }],
      total: 1,
    });
  });

  it("keeps Zoonk's name for Zoonk's own page", async () => {
    await expect(requestBrandPage({ locale: "en", website: "zoonk.com" })).resolves.toMatchObject({
      slug: "zoonk-com",
      status: "accepted",
    });

    await expect(
      requestBrandPage({ locale: "en", website: `zoonk-${newDomain()}` }),
    ).resolves.toMatchObject({ slug: expect.stringMatching(/^company-/u), status: "accepted" });

    await expect(
      requestBrandPage({ locale: "en", website: "acme.zoonk.app" }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("opens Zoonk's own page at an address on zoonk.com, which nobody else can have", async () => {
    await requestBrandPage({ locale: "en", website: "zoonk.com" });

    const [zoonk, other] = await Promise.all([
      db.query.organizations.findFirst({ where: { domain: "zoonk.com" } }).then(foundRow),
      brandSiteFixture(),
    ]);

    const owner = await userFixture();

    await Promise.all([
      db
        .update(tables.brandSites)
        .set({ claimedAt: new Date(), state: "ready" })
        .where(matching.brandSites({ organizationId: zoonk.id })),
      db
        .insert(tables.members)
        .values({ organizationId: zoonk.id, role: "owner", userId: owner.id }),
      subscriptionFixture({ plan: "brand", referenceId: zoonk.id }),
      subscriptionFixture({ plan: "brand", referenceId: other.organization.id }),
    ]);

    const connect = (hostname: string) =>
      pressAsOwner({
        action: { input: { hostname }, kind: "connectDomain" },
        organizationId: zoonk.id,
        owner,
      });

    const unusable = { problem: "addressRefused", status: "refused" };

    await expect(
      pressAsOwner({
        action: { input: { hostname: "learn.zoonk.com" }, kind: "connectDomain" },
        organizationId: other.organization.id,
        owner: other.owner,
      }),
    ).resolves.toStrictEqual(unusable);

    await expect(connect("api.zoonk.com")).resolves.toStrictEqual(unusable);
    await expect(connect("learn.zoonk.com")).resolves.toStrictEqual({ status: "done" });
    await expect(findLiveSite("learn.zoonk.com")).resolves.toBeNull();

    await db
      .update(tables.siteDomains)
      .set({ provedAt: new Date(), verifiedAt: new Date() })
      .where(matching.siteDomains({ organizationId: zoonk.id }));

    await expect(findLiveSite("learn.zoonk.com")).resolves.toMatchObject({
      canonicalHost: "learn.zoonk.com",
      custom: true,
      organizationId: zoonk.id,
    });
  });

  it("stops at its own daily ceiling, which guests learning on zoonk.com never pay for, and keeps a refused site refused", async () => {
    const [late, scam] = [newDomain(), newDomain()];
    vi.mocked(countOnceToday).mockResolvedValueOnce(false);

    await expect(requestBrandPage({ locale: "en", website: late })).resolves.toStrictEqual({
      status: "limited",
    });

    await expect(
      db.$count(tables.organizations, eq(tables.organizations.domain, late)),
    ).resolves.toBe(0);

    await requestBrandPage({ locale: "en", website: scam });

    expect(countOnceToday).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ key: "brand-pages" }),
    );

    expect(claimGuestSpend).not.toHaveBeenCalled();

    await db
      .update(tables.brandSites)
      .set({ siteKind: "deceptive", state: "refused" })
      .where(eq(tables.brandSites.organizationId, await organizationIdOf(scam)));

    await expect(requestBrandPage({ locale: "en", website: scam })).resolves.toStrictEqual({
      status: "invalid",
    });
  });

  it("finds the pages whose writing was lost, and gives up on a language that keeps failing", async () => {
    const [lost, writing, claimed, old] = await Promise.all(
      Array.from({ length: 4 }, async () => {
        const domain = newDomain();
        await requestBrandPage({ locale: "en", website: domain });
        return organizationIdOf(domain);
      }),
    );

    if (!lost || !writing || !claimed || !old) {
      throw new Error("Missing pages");
    }

    await db
      .update(tables.brandSites)
      .set({ claimedAt: new Date(), languages: ["en", "pt"], state: "ready" })
      .where(matching.brandSites({ organizationId: { in: [claimed, old] } }));

    await db
      .insert(tables.brandPages)
      .values(
        [claimed, old].map((organizationId) => ({
          example: "keep my moss green",
          language: "en",
          organizationId,
        })),
      );

    await Promise.all([
      lastTouched(lost, MS_PER_HOUR),
      lastTouched(claimed, MS_PER_HOUR),
      lastTouched(old, 4 * MS_PER_DAY),
    ]);

    const ours = new Set([lost, writing, claimed, old]);
    const owed = await listOwedBrandPages();
    const found = owed.filter((job) => ours.has(job.organizationId));

    expect(found).toHaveLength(2);

    expect(found).toStrictEqual(
      expect.arrayContaining([
        { language: "en", organizationId: lost },
        { language: "pt", organizationId: claimed },
      ]),
    );
  });
});
