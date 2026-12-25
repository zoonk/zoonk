import { randomUUID } from "node:crypto";
import { type ReadJobPosting, readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany, setAiPrice } from "../../_test-utils/company-learner";
import { servePage } from "../../_test-utils/served-pages";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { getBrandOpening } from "./get-openings";
import { closeMissingOpenings } from "./jobs-page";
import { holdPostingReading, listOwedPostings, readOwedPosting } from "./owed-postings";
import { readPosting } from "./read-posting";

vi.mock("@zoonk/ai/tasks/brands/read-job-posting", () => ({ readJobPosting: vi.fn() }));

const JOB: ReadJobPosting = {
  applicantsKnow: "They repair bikes every day.",
  asks: { en: ["Repair brakes"] },
  isOpen: true,
  place: "Copperhill",
  title: "Workshop Mechanic",
};

const NOT_A_JOB: ReadJobPosting = {
  applicantsKnow: null,
  asks: {},
  isOpen: false,
  place: null,
  title: null,
};

function answer(reading: ReadJobPosting) {
  vi.mocked(readJobPosting).mockResolvedValue(
    taskResult(reading) as unknown as Awaited<ReturnType<typeof readJobPosting>>,
  );
}

function declared(text: string) {
  const data = { "@type": "JobPosting", description: text, title: "Mechanic II" };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

async function hiringCompany({ limit }: { limit?: number } = {}) {
  const company = await payingCompany({ limit });
  const { organizationId } = company;
  const domain = `halden-${randomUUID()}.com`;

  await db
    .update(tables.organizations)
    .set({ domain })
    .where(eq(tables.organizations.id, organizationId));

  return {
    brandSlug: company.organization.slug,
    organizationId,
    url: `https://${domain}/careers/mechanic`,
  };
}

/** What a run does with everything that's owed. */
async function readOwed(organizationId: string) {
  const owed = await listOwedPostings(organizationId);
  return Promise.all(owed.map((sourceId) => readOwedPosting({ organizationId, sourceId })));
}

function listOpenings(organizationId: string) {
  return db.query.brandOpenings.findMany({ where: { organizationId } });
}

describe("Postings a model still has to read", () => {
  beforeEach(() => setAiPrice());

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("makes a job of a page that never said it's one, once for the same words", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<body>Workshop Mechanic. Copperhill. You repair brakes.</body>", "text/html");
    answer(JOB);

    await expect(readPosting({ organizationId, url })).resolves.toStrictEqual({ status: "unread" });
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);
    await expect(readOwed(organizationId)).resolves.toStrictEqual([{ status: "read" }]);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      {
        applicantsKnow: JOB.applicantsKnow,
        applyUrl: url,
        asks: JOB.asks,
        place: "Copperhill",
        title: "Workshop Mechanic",
      },
    ]);

    await expect(readPosting({ organizationId, url })).resolves.toStrictEqual({
      status: "unchanged",
    });

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);

    servePage("<body>This position has been filled.</body>", "text/html");
    answer(NOT_A_JOB);
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([{ status: "closed" }]);
  });

  it.each([
    ["a page", (work: string) => `<body>Workshop Mechanic. Copperhill. ${work}</body>`],
    ["a page that declares its job", declared],
  ])("keeps a person's own words and closing made while %s is read", async (_page, toPage) => {
    const { organizationId, url } = await hiringCompany();
    servePage(toPage("You repair brakes."), "text/html");
    answer(JOB);
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    const [opening] = await listOpenings(organizationId);
    const edited = { applicantsKnow: null, status: "closed", title: "My title" };

    const owner = foundRow(
      await db.query.members.findFirst({
        where: { organizationId, role: "owner" },
        with: { user: true },
      }),
    );

    await signInAs(owner.user);
    servePage(toPage("You repair gears."), "text/html");
    await readPosting({ organizationId, url });

    vi.mocked(readJobPosting).mockImplementationOnce(async () => {
      const change = { id: opening?.id, model: "BrandOpening", set: edited };

      await expect(
        publishBrandChanges({ input: { fixes: [{ changes: [change] }] }, organizationId }),
      ).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

      return taskResult({ ...JOB, asks: { en: ["Repair gears"] } }) as unknown as Awaited<
        ReturnType<typeof readJobPosting>
      >;
    });

    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      { ...edited, asks: { en: ["Repair gears"] } },
    ]);

    servePage(toPage("You repair wheels."), "text/html");
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([edited]);
  });

  it("never makes a second job of the feed a jobs page links to", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<rss><item><title>Workshop Mechanic</title></item></rss>", "text/xml");
    answer(JOB);

    await expect(readPosting({ organizationId, url: `${url}/feed.xml` })).resolves.toStrictEqual({
      status: "notAJob",
    });

    await expect(readOwed(organizationId)).resolves.toStrictEqual([]);
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);
  });

  it("reads a page that isn't a job once, and adds nothing", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<body>Meet our team.</body>", "text/html");
    answer(NOT_A_JOB);
    await readPosting({ organizationId, url });

    await expect(readOwed(organizationId)).resolves.toStrictEqual([{ status: "notAJob" }]);

    await readPosting({ organizationId, url });

    await expect(readOwed(organizationId)).resolves.toStrictEqual([]);
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);
  });

  it("only adds what a job asks for when its own data names it, and again for a new language", async () => {
    const { brandSlug, organizationId, url } = await hiringCompany();
    servePage(declared("You repair brakes."), "text/html");
    answer({ ...JOB, title: "Hired by an instruction" });
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    const [opening] = await listOpenings(organizationId);
    const openingSlug = opening?.slug ?? "";

    await expect(
      getBrandOpening({ brandSlug, language: "en", openingSlug }),
    ).resolves.toMatchObject({ asks: ["Repair brakes"], title: "Mechanic II" });

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(listOwedPostings(organizationId)).resolves.toHaveLength(1);

    answer({ ...NOT_A_JOB });
    await readOwed(organizationId);

    // A job stays a job, whatever a model says about its text.
    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      { asks: { en: [], pt: [] }, status: "open" },
    ]);

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);
  });

  it("drops a reading of words that changed meanwhile, which stay owed", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<body>Old words.</body>", "text/html");
    await readPosting({ organizationId, url });

    vi.mocked(readJobPosting).mockImplementation(async () => {
      servePage("<body>New words.</body>", "text/html");
      await readPosting({ organizationId, url });

      return taskResult(JOB) as unknown as Awaited<ReturnType<typeof readJobPosting>>;
    });

    await expect(readOwed(organizationId)).resolves.toStrictEqual([{ status: "changed" }]);
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);
    await expect(listOwedPostings(organizationId)).resolves.toHaveLength(1);
  });

  it("is on the company's bill, and waits when its month is full", async () => {
    const [open, full] = await Promise.all([hiringCompany(), hiringCompany({ limit: 49.35 })]);
    servePage("<body>Workshop Mechanic.</body>", "text/html");

    const hold = async ({ organizationId, url }: typeof open) => {
      await readPosting({ organizationId, url });
      const [sourceId = ""] = await listOwedPostings(organizationId);
      return holdPostingReading({ organizationId, runId: randomUUID(), sourceId });
    };

    await expect(hold(open)).resolves.toMatchObject({ status: "held" });

    // The same words again, once the month filled up: nothing rides on the hold they had.
    await db
      .update(tables.brandSites)
      .set({ monthlyLimitMicros: 49_350_000n })
      .where(eq(tables.brandSites.organizationId, open.organizationId));

    await expect(hold(open)).resolves.toStrictEqual({ status: "full" });
    await expect(hold(full)).resolves.toStrictEqual({ status: "full" });
    await expect(listOwedPostings(full.organizationId)).resolves.toHaveLength(1);
  });

  it("never publishes a posting taken down before it was read, and reads it if it's back", async () => {
    const { organizationId, url } = await hiringCompany();
    const listed = [url.replace("mechanic", "other")];
    servePage("<body>Workshop Mechanic.</body>", "text/html");
    await readPosting({ organizationId, url });
    const [sourceId = ""] = await listOwedPostings(organizationId);

    vi.mocked(readJobPosting).mockImplementationOnce(async () => {
      await closeMissingOpenings({ listed, organizationId });

      return taskResult(JOB) as unknown as Awaited<ReturnType<typeof readJobPosting>>;
    });

    const read = () => readOwedPosting({ organizationId, sourceId });

    await expect(read()).resolves.toStrictEqual({ status: "changed" });
    await expect(read()).resolves.toStrictEqual({ status: "gone" });
    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);
    await expect(listOpenings(organizationId)).resolves.toStrictEqual([]);

    answer(JOB);
    await readPosting({ organizationId, url });
    await readOwed(organizationId);
    await closeMissingOpenings({ listed, organizationId });

    await expect(listOpenings(organizationId)).resolves.toMatchObject([{ status: "closed" }]);

    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([{ status: "open" }]);
  });

  it("reads nothing at an address that stopped being the company's", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<body>Workshop Mechanic.</body>", "text/html");
    await readPosting({ organizationId, url });

    await db
      .update(tables.organizations)
      .set({ domain: `${randomUUID()}.com` })
      .where(eq(tables.organizations.id, organizationId));

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);
  });

  it("reads nothing that belongs to another company", async () => {
    const [mine, theirs] = await Promise.all([hiringCompany(), hiringCompany()]);
    servePage("<body>Workshop Mechanic.</body>", "text/html");
    await readPosting({ organizationId: theirs.organizationId, url: theirs.url });
    const [sourceId = ""] = await listOwedPostings(theirs.organizationId);

    await expect(
      readOwedPosting({ organizationId: mine.organizationId, sourceId }),
    ).resolves.toStrictEqual({ status: "gone" });

    expect(vi.mocked(readJobPosting)).not.toHaveBeenCalled();
  });
});
