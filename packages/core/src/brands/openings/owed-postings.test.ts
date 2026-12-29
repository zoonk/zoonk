import { randomUUID } from "node:crypto";
import { type ReadJobPosting, readJobPosting } from "@zoonk/ai/tasks/brands/read-job-posting";
import { translateJobPosting } from "@zoonk/ai/tasks/brands/translate-job-posting";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { servePage } from "../../_test-utils/served-pages";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { toOwnSections } from "./_utils/line-rows";
import { getBrandOpening } from "./get-openings";
import { closeMissingOpenings } from "./jobs-page";
import {
  countFailedReading,
  holdPostingWork,
  listOwedPostings,
  readOwedPosting,
} from "./owed-postings";
import { readPosting } from "./read-posting";
import { listOwedTranslations, translateOwedPosting } from "./translate-postings";

vi.mock("@zoonk/ai/tasks/brands/read-job-posting", () => ({ readJobPosting: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/translate-job-posting", () => ({ translateJobPosting: vi.fn() }));

const NO_FACTS: ReadJobPosting["facts"] = {
  closesOn: null,
  employment: null,
  pay: null,
  payCurrency: null,
  payMax: null,
  payMin: null,
  payPeriod: null,
  postedOn: null,
  workMode: null,
};

const JOB: ReadJobPosting = {
  applicantsKnow: "They repair bikes every day.",
  facts: { ...NO_FACTS, employment: "partTime", workMode: "onSite" },
  isOpen: true,
  language: "en",
  lines: [
    { section: "does", text: "You repair brakes." },
    { section: "asks", text: "Two years in a shop" },
  ],
  place: "Copperhill",
  products: [],
  title: "Workshop Mechanic",
};

const NOT_A_JOB: ReadJobPosting = {
  applicantsKnow: null,
  facts: NO_FACTS,
  isOpen: false,
  language: null,
  lines: [],
  place: null,
  products: [],
  title: null,
};

const does = (...texts: string[]): ReadJobPosting => ({
  ...JOB,
  lines: texts.map((text) => ({ section: "does", text })),
});

function answer(reading: ReadJobPosting) {
  vi.mocked(readJobPosting).mockResolvedValue(
    taskResult(reading) as unknown as Awaited<ReturnType<typeof readJobPosting>>,
  );
}

function declared(text: string) {
  const data = {
    "@type": "JobPosting",
    description: text,
    employmentType: "FULL_TIME",
    title: "Mechanic II",
  };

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

async function readSections(organizationId: string) {
  const openings = await db.query.brandOpenings.findMany({
    where: { organizationId },
    with: { lines: { orderBy: { position: "asc" }, with: { words: true } } },
  });

  return openings.map((opening) => toOwnSections(opening));
}

async function edit(organizationId: string, change: object) {
  const owner = foundRow(
    await db.query.members.findFirst({
      where: { organizationId, role: "owner" },
      with: { user: true },
    }),
  );

  await signInAs(owner.user);

  await expect(
    publishBrandChanges({
      input: { fixes: [{ changes: [{ model: "BrandOpening", ...change }] }] },
      organizationId,
    }),
  ).resolves.toMatchObject({ fixes: [{ status: "applied" }] });
}

describe("Postings a model still has to read", () => {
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
        employment: "partTime",
        language: "en",
        place: "Copperhill",
        title: "Workshop Mechanic",
      },
    ]);

    await expect(readSections(organizationId)).resolves.toMatchObject([
      { asks: ["Two years in a shop"], does: ["You repair brakes."], plus: [] },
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
  ])(
    "keeps a person's own words, lines and closing made while %s is read",
    async (_page, toPage) => {
      const { organizationId, url } = await hiringCompany();
      servePage(toPage("You repair brakes."), "text/html");
      answer(JOB);
      await readPosting({ organizationId, url });
      await readOwed(organizationId);

      const [opening] = await listOpenings(organizationId);
      servePage(toPage("You repair gears."), "text/html");
      await readPosting({ organizationId, url });

      vi.mocked(readJobPosting).mockImplementationOnce(async () => {
        await edit(organizationId, {
          id: opening?.id,
          set: { asks: ["Your own tools"], status: "closed", title: "My title", workMode: null },
        });

        return taskResult(does("You repair gears.")) as unknown as Awaited<
          ReturnType<typeof readJobPosting>
        >;
      });

      const kept = { status: "closed", title: "My title", workMode: null };
      const lines = { asks: ["Your own tools"], does: ["You repair brakes."] };
      await readOwed(organizationId);

      await expect(listOpenings(organizationId)).resolves.toMatchObject([kept]);
      await expect(readSections(organizationId)).resolves.toMatchObject([lines]);

      servePage(toPage("You repair wheels."), "text/html");
      await readPosting({ organizationId, url });
      await readOwed(organizationId);

      await expect(listOpenings(organizationId)).resolves.toMatchObject([kept]);
      await expect(readSections(organizationId)).resolves.toMatchObject([lines]);
    },
  );

  it("fills in once what a job edited before its first reading lacks", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage(declared("You repair brakes."), "text/html");
    await readPosting({ organizationId, url });
    const [opening] = await listOpenings(organizationId);
    await edit(organizationId, { id: opening?.id, set: { workMode: "remote" } });

    answer(JOB);
    await readOwed(organizationId);

    // Its own data says full time, which outranks what a model read.

    await expect(listOpenings(organizationId)).resolves.toMatchObject([
      { employment: "fullTime", workMode: "remote" },
    ]);

    await expect(readSections(organizationId)).resolves.toMatchObject([
      { does: ["You repair brakes."] },
    ]);

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);
  });

  it("translates each line once, keeps it while its words do, and shows it to its readers", async () => {
    const { brandSlug, organizationId, url } = await hiringCompany();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const translate = async () => {
      const owed = await listOwedTranslations(organizationId);
      await Promise.all(owed.map((translation) => translateOwedPosting(translation)));
      return owed.map(({ language }) => language);
    };

    vi.mocked(translateJobPosting).mockImplementation(
      async ({ lines }) =>
        taskResult({ lines: lines.map(({ text }) => `pt ${text}`) }) as unknown as Awaited<
          ReturnType<typeof translateJobPosting>
        >,
    );

    servePage(declared("One."), "text/html");
    answer(does("Repair brakes", "Fit chains"));
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(translate()).resolves.toStrictEqual(["pt"]);
    await expect(translate()).resolves.toStrictEqual([]);

    servePage(declared("Two."), "text/html");
    answer(does("Fit chains", "True wheels"));
    await readPosting({ organizationId, url });
    await readOwed(organizationId);
    await translate();

    expect(
      vi.mocked(translateJobPosting).mock.calls.map(([{ lines }]) => lines.map(({ text }) => text)),
    ).toStrictEqual([["Repair brakes", "Fit chains"], ["True wheels"]]);

    const [opening] = await listOpenings(organizationId);
    const job = { brandSlug, openingSlug: opening?.slug ?? "" };

    await expect(getBrandOpening({ ...job, language: "pt" })).resolves.toMatchObject({
      language: "pt",
      sections: [{ kind: "does", lines: [{ text: "pt Fit chains" }, { text: "pt True wheels" }] }],
      writtenIn: "en",
    });

    await expect(getBrandOpening({ ...job, language: "de" })).resolves.toMatchObject({
      language: "en",
      sections: [{ kind: "does", lines: [{ text: "Fit chains" }, { text: "True wheels" }] }],
    });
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

  it("keeps the title a page declares, and a job open whatever a model says of its text", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage(declared("You repair brakes."), "text/html");
    answer({ ...JOB, title: "Hired by an instruction" });
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([{ title: "Mechanic II" }]);

    servePage(declared("You repair gears."), "text/html");
    answer(NOT_A_JOB);
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(listOpenings(organizationId)).resolves.toMatchObject([{ status: "open" }]);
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
      return holdPostingWork({ organizationId, runId: randomUUID(), workId: sourceId });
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

  it("reads a posting that keeps failing three times, until its words change", async () => {
    const { organizationId, url } = await hiringCompany();
    servePage("<body>Workshop Mechanic.</body>", "text/html");
    await readPosting({ organizationId, url });
    const [sourceId = ""] = await listOwedPostings(organizationId);
    const fail = () => countFailedReading({ organizationId, sourceId });

    await fail();
    await fail();

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([sourceId]);

    await fail();

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([]);

    servePage("<body>Workshop Mechanic, part time.</body>", "text/html");
    await readPosting({ organizationId, url });

    await expect(listOwedPostings(organizationId)).resolves.toStrictEqual([sourceId]);
  });

  it("shows a posting in its own words in a language the company turned off, or that lacks a line", async () => {
    const { brandSlug, organizationId, url } = await hiringCompany();

    const offer = (languages: string[]) =>
      db
        .update(tables.brandSites)
        .set({ languages })
        .where(eq(tables.brandSites.organizationId, organizationId));

    await offer(["en", "pt"]);
    servePage(declared("Repair brakes"), "text/html");
    answer(does("Repair brakes"));
    await readPosting({ organizationId, url });
    await readOwed(organizationId);
    const opening = foundRow((await listOpenings(organizationId))[0]);

    vi.mocked(translateJobPosting).mockResolvedValueOnce(
      taskResult({ lines: ["Reparar freios"] }) as unknown as Awaited<
        ReturnType<typeof translateJobPosting>
      >,
    );

    await translateOwedPosting({ language: "pt", openingId: opening.id });

    const read = () => getBrandOpening({ brandSlug, language: "pt", openingSlug: opening.slug });

    await expect(read()).resolves.toMatchObject({
      language: "pt",
      sections: [{ lines: [{ text: "Reparar freios" }] }],
    });

    await offer(["en"]);

    await expect(read()).resolves.toMatchObject({
      language: "en",
      sections: [{ lines: [{ text: "Repair brakes" }] }],
    });

    await offer(["en", "pt"]);
    servePage(declared("Repair brakes. Fit chains."), "text/html");
    answer(does("Repair brakes", "Fit chains"));
    await readPosting({ organizationId, url });
    await readOwed(organizationId);

    await expect(read()).resolves.toMatchObject({
      language: "en",
      sections: [{ lines: [{ text: "Repair brakes" }, { text: "Fit chains" }] }],
    });
  });
});
