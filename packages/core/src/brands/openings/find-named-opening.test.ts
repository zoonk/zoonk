import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { findNamedOpening } from "./find-named-opening";

async function company({ name, titles }: { name: string; titles: Record<string, string> }) {
  const { organization, site } = await brandSiteFixture({ name });

  await prisma.brandOpening.createMany({
    data: Object.entries(titles).map(([slug, title]) => ({
      applyUrl: "https://halden.com/apply",
      asks: { en: ["Answer riders"] },
      organizationId: organization.id,
      slug,
      status: slug === "closed" ? ("closed" as const) : ("open" as const),
      title,
    })),
  });

  return { name: organization.name, site };
}

function find(companyName: string, jobTitle: string) {
  return findNamedOpening({ companyName, jobTitle, language: "en" });
}

describe(findNamedOpening, () => {
  it("finds the open job the words name, by the closest title", async () => {
    const { name } = await company({
      name: `Halden ${randomUUID()}`,
      titles: {
        closed: "Workshop Mechanic",
        lead: "Lead Developer Support Engineer",
        support: "Developer Support Engineer",
      },
    });

    await expect(find(name.toUpperCase(), "support engineer")).resolves.toMatchObject({
      company: { name },
      opening: { asks: ["Answer riders"], slug: "support" },
    });

    await expect(find(name, "Workshop Mechanic")).resolves.toBeNull();
    await expect(find(name, "Accountant")).resolves.toBeNull();
    await expect(find("Nobody Knows Them", "support engineer")).resolves.toBeNull();
  });

  it("points to neither of two companies with one name, nor to a page that isn't public", async () => {
    const [shared, hidden] = [`Kite ${randomUUID()}`, `Tide ${randomUUID()}`];
    const titles = { support: "Support Engineer" };

    const [{ site }] = await Promise.all([
      company({ name: hidden, titles }),
      company({ name: shared, titles }),
      company({ name: shared, titles }),
    ]);

    await prisma.brandSite.update({ data: { claimedAt: null }, where: { id: site.id } });

    await expect(find(shared, "support engineer")).resolves.toBeNull();
    await expect(find(hidden, "support engineer")).resolves.toBeNull();
  });
});
