import { randomUUID } from "node:crypto";
import { countRows, executeSql, found, prisma, sql } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { countOnceToday } from "../_utils/daily-count";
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
  const { id } = await prisma.orm.public.Organization.where({ domain }).firstOrThrow();
  return id;
}

/** Ages the page past Prisma's own `updatedAt`. */
async function lastTouched(organizationId: string, ago: number) {
  const updatedAt = new Date(Date.now() - ago);

  await executeSql(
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
      countRows(prisma.orm.public.Organization.where((row) => row.domain.in(domains))),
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

  it("stops at its own daily ceiling, which guests learning on zoonk.com never pay for, and keeps a refused site refused", async () => {
    const [late, scam] = [newDomain(), newDomain()];
    vi.mocked(countOnceToday).mockResolvedValueOnce(false);

    await expect(requestBrandPage({ locale: "en", website: late })).resolves.toStrictEqual({
      status: "limited",
    });

    await expect(countRows(prisma.orm.public.Organization.where({ domain: late }))).resolves.toBe(
      0,
    );

    await requestBrandPage({ locale: "en", website: scam });

    expect(countOnceToday).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ key: "brand-pages" }),
    );

    expect(claimGuestSpend).not.toHaveBeenCalled();

    await found(
      prisma.orm.public.BrandSite.where({ organizationId: await organizationIdOf(scam) }).updateAll(
        { siteKind: "deceptive", state: "refused" },
      ),
    );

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

    await prisma.orm.public.BrandSite.where((row) =>
      row.organizationId.in([claimed, old]),
    ).updateAndCount({ claimedAt: new Date(), languages: ["en", "pt"], state: "ready" });

    await prisma.orm.public.BrandPage.createAndCount(
      [claimed, old].map((organizationId) => ({
        example: "keep my moss green",
        language: "en",
        organizationId,
        question: "What do you grow?",
      })),
    );

    await Promise.all([
      lastTouched(lost, MS_PER_HOUR),
      lastTouched(claimed, MS_PER_HOUR),
      lastTouched(old, 4 * MS_PER_DAY),
    ]);

    const ours = new Set([lost, writing, claimed, old]);
    const owed = await listOwedBrandPages();
    const theirs = owed.filter((job) => ours.has(job.organizationId));

    expect(theirs).toHaveLength(2);

    expect(theirs).toStrictEqual(
      expect.arrayContaining([
        { language: "en", organizationId: lost },
        { language: "pt", organizationId: claimed },
      ]),
    );
  });
});
