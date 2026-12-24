import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { getCourse } from "../../courses/get-course-by-slug";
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
  const { id } = await prisma.organization.findUniqueOrThrow({ where: { domain } });
  return id;
}

/** Ages the page past Prisma's own `updatedAt`. */
async function lastTouched(organizationId: string, ago: number) {
  const updatedAt = new Date(Date.now() - ago);
  await prisma.$executeRaw`UPDATE brand_sites SET updated_at = ${updatedAt} WHERE organization_id = ${organizationId}::uuid`;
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

    await expect(prisma.organization.count({ where: { domain: { in: domains } } })).resolves.toBe(
      48,
    );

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

    await expect(prisma.organization.count({ where: { domain: late } })).resolves.toBe(0);

    await requestBrandPage({ locale: "en", website: scam });

    expect(countOnceToday).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ key: "brand-pages" }),
    );

    expect(claimGuestSpend).not.toHaveBeenCalled();

    await prisma.brandSite.update({
      data: { siteKind: "deceptive", state: "refused" },
      where: { organizationId: await organizationIdOf(scam) },
    });

    await expect(requestBrandPage({ locale: "en", website: scam })).resolves.toStrictEqual({
      status: "invalid",
    });
  });

  it("keeps the links to a brand's courses when someone makes a page for it", async () => {
    const domain = `get${newDomain()}`;
    const { id, slug } = await organizationFixture({ domain });
    const course = await companyCourseFixture({ organizationId: id });
    const link = { brandSlug: slug, courseSlug: course.course.slug };

    const page = await requestBrandPage({ locale: "en", website: domain });

    expect(page).toMatchObject({ slug: domain.replaceAll(".", "-"), status: "accepted" });
    await expect(getCourse(link)).resolves.toMatchObject({ id: course.course.id });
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

    await prisma.brandSite.updateMany({
      data: { claimedAt: new Date(), languages: ["en", "pt"], state: "ready" },
      where: { organizationId: { in: [claimed, old] } },
    });

    await prisma.brandPage.createMany({
      data: [claimed, old].map((organizationId) => ({
        example: "keep my moss green",
        language: "en",
        organizationId,
        question: "What do you grow?",
      })),
    });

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
