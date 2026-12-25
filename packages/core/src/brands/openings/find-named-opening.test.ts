import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { findNamedOpening } from "./find-named-opening";

function toLabel(name: string): string {
  return name.replaceAll(/\W/gu, "").toLowerCase();
}

async function company({
  domain,
  name,
  titles,
}: {
  domain?: string;
  name: string;
  titles: Record<string, string>;
}) {
  const { organization, site } = await brandSiteFixture({ name });

  await db
    .update(tables.organizations)
    .set({ domain: domain ?? `${toLabel(name)}.com` })
    .where(eq(tables.organizations.id, organization.id));

  await db
    .insert(tables.brandOpenings)
    .values(
      Object.entries(titles).map(([slug, title]) => ({
        applyUrl: "https://halden.example/apply",
        asks: { en: ["Answer riders"] },
        organizationId: organization.id,
        slug,
        status: slug === "closed" ? ("closed" as const) : ("open" as const),
        title,
      })),
    );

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

  it("believes a name only at an address that has it", async () => {
    const word = `halden${randomUUID().slice(0, 8)}`;
    const titles = { support: "Support Engineer" };

    await Promise.all(
      [`jobs-${word}.com`, `${word}.github.io`, "halden.com"].map((domain) =>
        company({ domain, name: word, titles }),
      ),
    );

    await expect(find(word, "support engineer")).resolves.toBeNull();

    await company({ domain: `${word}.com`, name: word, titles });

    await expect(find(word, "support engineer")).resolves.toMatchObject({
      company: { domain: `${word}.com` },
      opening: { slug: "support" },
    });
  });

  it("points to neither of two companies with one name, nor to a page that isn't public", async () => {
    const [shared, hidden] = [`Kite ${randomUUID()}`, `Tide ${randomUUID()}`];
    const titles = { support: "Support Engineer" };

    const [{ site }] = await Promise.all([
      company({ name: hidden, titles }),
      company({ domain: `${toLabel(shared)}.com`, name: shared, titles }),
      company({ domain: `${toLabel(shared)}.dev`, name: shared, titles }),
    ]);

    await db
      .update(tables.brandSites)
      .set({ claimedAt: null })
      .where(eq(tables.brandSites.id, site.id));

    await expect(find(shared, "support engineer")).resolves.toBeNull();
    await expect(find(hidden, "support engineer")).resolves.toBeNull();
  });
});
