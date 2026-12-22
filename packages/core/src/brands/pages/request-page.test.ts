import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { listBrandPages } from "./manage";
import { requestBrandPage, requestProspectPages } from "./request-page";
import { listOwedBrandPages } from "./resume-page";
import { startPages } from "./start-pages";

vi.mock("./start-pages", () => ({ startPages: vi.fn() }));

vi.mock("../../entitlements/_utils/guest-spend-budget", () => ({
  claimGuestSpend: vi.fn(async () => true),
}));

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
  it("makes fifty prospects' pages with one passkey, once each, outside the guests' budget", async () => {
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
    expect(claimGuestSpend).not.toHaveBeenCalled();

    await expect(
      listBrandPages({ limit: 5, offset: 0, search: domains[0] }),
    ).resolves.toMatchObject({
      pages: [{ link: expect.stringContaining("/open/"), state: "reading" }],
      total: 1,
    });
  });

  it("makes nothing once guests spent the day's budget, and keeps a refused site refused", async () => {
    const [domain, scam] = [newDomain(), newDomain()];
    vi.mocked(claimGuestSpend).mockResolvedValueOnce(false);

    await expect(requestBrandPage({ locale: "en", website: domain })).resolves.toStrictEqual({
      status: "limited",
    });

    await expect(prisma.organization.count({ where: { domain } })).resolves.toBe(0);

    await requestBrandPage({ locale: "en", website: scam });

    await prisma.brandSite.update({
      data: { siteKind: "deceptive", state: "refused" },
      where: { organizationId: await organizationIdOf(scam) },
    });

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
