import { randomUUID } from "node:crypto";
import { findRoleBrand } from "@zoonk/ai/tasks/research/find-role-brand";
import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { servePage } from "../../../../../packages/core/src/_test-utils/served-pages";
import { startRoleBrands } from "./role-brands-workflow";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));
vi.mock("@zoonk/ai/tasks/research/find-role-brand", () => ({ findRoleBrand: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", () => ({
  judgeBrandSite: vi.fn(async () => ({ kind: "government" })),
}));

vi.mock("@zoonk/ai/tasks/brands/search-brand-site", () => ({ searchBrandSite: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/describe-brand", () => ({
  describeBrand: vi.fn(async ({ domain }: { domain: string }) => {
    if (domain.startsWith("unavailable-")) {
      throw new Error("Unavailable");
    }

    return taskResult({ line: "An art school for adults.", name: "Harbor School" });
  }),
}));

vi.mock("@zoonk/core/follow-ups/follow-up-starter", () => ({ startFollowUps: vi.fn() }));

describe(startRoleBrands, () => {
  it("links a public school, never a site that only looks like a public body, and retries a failed description", async () => {
    const { id: userId } = await userFixture();
    const domain = `harbor-${randomUUID()}.gov.br`;
    const lookalike = domain.replace(".gov.br", ".org");
    const school = randomUUID();
    const employer = randomUUID();
    const failed = randomUUID();
    const impostor = randomUUID();
    const common = { isCurrent: true, isShown: true, title: "Private title", userId };

    await db.insert(tables.profileRoles).values([
      { ...common, kind: "school", lookupKey: school, placeName: "Harbor" },
      { ...common, kind: "work", lookupKey: failed, placeName: "West Harbor" },
      { ...common, kind: "work", lookupKey: employer, placeName: "Central Hospital" },
      { ...common, kind: "work", lookupKey: impostor, placeName: "Harbor Council" },
    ]);

    const site = "Harbor School teaches drawing and painting in evening classes for adults. ";
    servePage(`<title>Harbor School</title><p>${site.repeat(8)}</p>`, "text/html");

    vi.mocked(findRoleBrand).mockImplementation(async ({ kind, name }) => {
      const websites: Record<string, string> = {
        "Harbor Council": `https://${lookalike}`,
        "West Harbor": `https://unavailable-${domain}`,
      };

      return taskResult({
        website: kind === "school" ? `https://${domain}` : (websites[name] ?? null),
      });
    });

    const run = await startRoleBrands({
      id: randomUUID(),
      input: { city: null, country: null, keys: [school, employer, failed, impostor] },
      key: randomUUID(),
      kind: "findRoleBrands",
      revision: 1,
      userId,
    });

    await getRun(run).returnValue;

    const place = await db.query.organizations
      .findFirst({ where: { domain }, with: { brandPages: true } })
      .then(foundRow);

    const roles = await db.query.profileRoles.findMany({
      orderBy: { placeName: "asc" },
      where: { userId },
    });

    expect(place.name).toBe("Harbor School");
    expect(place.brandPages).toHaveLength(SUPPORTED_LOCALES.length);

    expect(roles).toMatchObject([
      { lookupKey: null, organizationId: null, placeName: "Central Hospital" },
      { lookupKey: null, organizationId: place.id, placeName: "Harbor" },
      { lookupKey: null, organizationId: null, placeName: "Harbor Council" },
      { lookupKey: null, organizationId: null, placeName: "West Harbor" },
    ]);

    const cached = await db.query.brandLookups.findMany({
      where: { key: { in: [failed, employer] } },
    });

    expect(cached).toMatchObject([{ key: employer, organizationId: null }]);

    expect(findRoleBrand).toHaveBeenCalledWith({
      analytics: { contentScope: "personal", traceId: run },
      city: null,
      country: null,
      kind: "school",
      name: "Harbor",
    });
  });
});
