import { randomUUID } from "node:crypto";
import { getCurrentHold } from "@zoonk/ai/provenance/hold";
import { readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import { translateJobPosting } from "@zoonk/ai/tasks/brands/translate-job-posting";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { Response as PageResponse, fetch } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getWorkflowMetadata } from "workflow";
import { payingCompany } from "../../../../../../packages/core/src/_test-utils/company-learner";
import { writeOwnLines } from "../../../../../../packages/core/src/brands/openings/_utils/line-rows";
import { openingsWorkflow } from "./openings-workflow";

vi.mock(import("undici"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetch: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/read-job-posting", () => ({ readJobPosting: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/translate-job-posting", () => ({ translateJobPosting: vi.fn() }));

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
  return db.query.brandOpenings.findMany({
    where: { organizationId },
    with: { lines: { with: { words: { orderBy: { language: "asc" } } } } },
  });
}

describe(openingsWorkflow, () => {
  const holds: (string | undefined)[] = [];

  beforeEach(() => {
    holds.length = 0;

    vi.mocked(translateJobPosting).mockImplementation(async () => {
      holds.push(getCurrentHold());
      return taskResult({ lines: ["Você conserta freios."] });
    });

    vi.mocked(readJobPosting).mockImplementation(async () => {
      holds.push(getCurrentHold());

      return taskResult({
        applicantsKnow: null,
        facts: {
          closesOn: null,
          employment: null,
          pay: null,
          payCurrency: null,
          payMax: null,
          payMin: null,
          payPeriod: null,
          postedOn: null,
          workMode: null,
        },
        isOpen: true,
        language: "en",
        lines: [{ section: "does", text: "You repair brakes." }],
        place: null,
        products: [],
        title: "Mechanic",
      });
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads and translates a posting, each on the company's hold, and ends the holds", async () => {
    const organizationId = await hiringCompany();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await openingsWorkflow(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      {
        lines: [{ words: [{ text: "You repair brakes." }, { text: "Você conserta freios." }] }],
        title: "Mechanic",
      },
    ]);

    const placed = await db.query.brandHolds.findMany({ where: { organizationId } });

    expect(new Set(holds)).toStrictEqual(new Set(placed.map((hold) => hold.id)));
    expect(placed).toHaveLength(2);
    expect(placed.every(({ settledAt }) => settledAt !== null)).toBe(true);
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

  it("stops paying for a translation that keeps failing, until the posting changes", async () => {
    recordFailureReports();
    const organizationId = await hiringCompany();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const tried = new Set<string | undefined>();

    vi.mocked(translateJobPosting).mockImplementation(async () => {
      tried.add(getCurrentHold());
      throw new Error("A line of the posting has no translation.");
    });

    const runDaily = async (days: number) => {
      for (let day = 0; day < days; day += 1) {
        vi.mocked(getWorkflowMetadata).mockReturnValue({
          ...getWorkflowMetadata(),
          workflowRunId: randomUUID(),
        });

        // oxlint-disable-next-line no-await-in-loop -- One day after another.
        await openingsWorkflow(organizationId);
      }
    };

    await runDaily(5);

    expect(tried.size).toBe(3);

    const [opening] = await listOpenings(organizationId);

    await db.transaction((tx) =>
      writeOwnLines(tx, {
        language: "en",
        lines: [{ section: "does", text: "You repair wheels." }],
        openingId: foundRow(opening).id,
      }),
    );

    await runDaily(1);

    expect(tried.size).toBe(4);
  });
});
