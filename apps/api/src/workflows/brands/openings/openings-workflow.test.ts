import { randomUUID } from "node:crypto";
import { getCurrentHold } from "@zoonk/ai/provenance/hold";
import { readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import { db, eq, tables } from "@zoonk/db";
import { Response as PageResponse, fetch } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  payingCompany,
  setAiPrice,
} from "../../../../../../packages/core/src/_test-utils/company-learner";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { openingsWorkflow } from "./openings-workflow";

vi.mock(import("undici"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetch: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/read-job-posting", () => ({ readJobPosting: vi.fn() }));

/** A company whose jobs page links to one job that doesn't say it's one in its own data. */
async function hiringCompany({ limit }: { limit?: number } = {}) {
  const { organizationId } = await payingCompany({ limit });
  const domain = `halden-${randomUUID()}.com`;
  const jobsUrl = `https://${domain}/careers`;

  await db
    .update(tables.organizations)
    .set({ domain })
    .where(eq(tables.organizations.id, organizationId));

  await db
    .update(tables.brandSites)
    .set({ jobsUrl })
    .where(eq(tables.brandSites.organizationId, organizationId));

  const pages = new Map([
    [jobsUrl, `<body><a href="${jobsUrl}/mechanic">Mechanic</a></body>`],
    [`${jobsUrl}/mechanic`, "<body>Mechanic. You repair brakes.</body>"],
  ]);

  vi.mocked(fetch).mockImplementation(
    async (url) =>
      new PageResponse(typeof url === "string" ? pages.get(url) : null, {
        headers: { "content-type": "text/html" },
      }),
  );

  return organizationId;
}

function listOpenings(organizationId: string) {
  return db.query.brandOpenings.findMany({ where: { organizationId } });
}

describe(openingsWorkflow, () => {
  const holds: (string | undefined)[] = [];

  beforeEach(() => {
    setAiPrice();
    holds.length = 0;

    vi.mocked(readJobPosting).mockImplementation(async () => {
      holds.push(getCurrentHold());

      return taskResult({
        applicantsKnow: null,
        asks: { en: ["Repair brakes"] },
        isOpen: true,
        place: null,
        title: "Mechanic",
      });
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads a posting on the company's hold, and ends the hold", async () => {
    const organizationId = await hiringCompany();
    await openingsWorkflow(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      { asks: { en: ["Repair brakes"] }, title: "Mechanic" },
    ]);

    const placed = await db.query.brandHolds.findMany({ where: { organizationId } });

    expect(holds).toStrictEqual(placed.map((hold) => hold.id));
    expect(placed).toHaveLength(1);
    expect(placed[0]?.settledAt).toBeInstanceOf(Date);
  });

  it("calls no model while the month's bill is full, and reads it once there's room", async () => {
    const organizationId = await hiringCompany({ limit: 49.35 });
    await openingsWorkflow(organizationId);

    expect(holds).toStrictEqual([]);
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);

    await db
      .update(tables.brandSites)
      .set({ monthlyLimitMicros: null })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await openingsWorkflow(organizationId);

    expect(holds).toHaveLength(1);
    await expect(listOpenings(organizationId)).resolves.toHaveLength(1);
  });
});
