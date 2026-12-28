import { randomUUID } from "node:crypto";
import { POST as requestPage } from "@/app/internal/brand-pages/route";
import { POST as startPages } from "@/app/internal/brand-pages/start/route";
import { drawBrandCoursePicture } from "@zoonk/ai/tasks/brands/brand-course-picture";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { checkAcademyLines } from "@zoonk/ai/tasks/brands/check-academy-lines";
import { describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { searchBrandSite } from "@zoonk/ai/tasks/brands/search-brand-site";
import { writeBrandAcademy } from "@zoonk/ai/tasks/brands/write-brand-academy";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { getSitePage } from "@zoonk/core/brands/sites/get-site";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { BRAND_PAGES_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { Response as PageResponse, fetch as fetchPage } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { servePage } from "../../../../../../packages/core/src/_test-utils/served-pages";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", async (original) => ({
  ...(await original<object>()),
  judgeBrandSite: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/brand-course-picture", () => ({ drawBrandCoursePicture: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/check-academy-lines", () => ({ checkAcademyLines: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/describe-brand", async (original) => ({
  ...(await original<object>()),
  describeBrand: vi.fn(),
}));

// The page's words, and a picture it still lacks, come after, in a run of their own.
vi.mock("@zoonk/ai/tasks/brands/describe-course-pictures", () => ({
  describeCoursePictures: vi.fn(async () => taskResult({ pictures: [] })),
}));

vi.mock("@zoonk/ai/tasks/brands/describe-product", () => ({
  describeProduct: vi.fn(async () => taskResult({ uses: [], words: {} })),
}));

vi.mock("@zoonk/ai/tasks/brands/organize-academy", () => ({
  organizeAcademy: vi.fn(async () => taskResult({ topics: [] })),
}));

vi.mock("@zoonk/ai/tasks/brands/find-on-brand-site", () => ({ findOnBrandSite: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/write-brand-academy", () => ({ writeBrandAcademy: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/search-brand-site", async (original) => ({
  ...(await original<object>()),
  searchBrandSite: vi.fn(),
}));

/** A file's first run also loads the workflow bundle, which is slow on a busy machine. */
const START_TIMEOUT_MS = 25_000;

const SITE_TEXT = `Fernwood Kilns makes the Ember kiln for home potters. ${"Fire clay evenly at home. ".repeat(20)}`;

const FOUND = {
  company: "Fernwood Kilns",
  customersGet: "A kiln.",
  products: [
    {
      customersKnow: "",
      lines: { en: "Fires clay evenly at home." },
      name: "Ember",
      quote: "Ember kiln for home potters",
    },
  ],
};

function course(title: string) {
  return {
    lessons: [
      {
        does: { part: "Fires evenly", quote: "Fire clay evenly at home" },
        title: `Fire it with the Ember: ${title}`,
      },
    ],
    line: `${title}, given away.`,
    picture: "a cracked bowl",
    product: "Ember",
    question: null,
    title,
  };
}

const ACADEMY = {
  customers: [],
  example: "glaze a bowl evenly",
  howTo: [{ courses: [course("Fire for a whole class")], product: "Ember" }],
  ideas: [course("Why your pots crack")],
  operated: ["Ember"],
  promise: "A kiln for home, and how to fire in it.",
};

const COMPANY = { line: "Kilns for potters who fire at home.", name: "Fernwood Kilns" };

async function keepEvery({ courses }: Parameters<typeof checkAcademyLines>[0]) {
  return taskResult({
    courses: courses.map((_, index) => ({
      line: "",
      number: index + 1,
      verdict: "keep" as const,
      why: "",
    })),
  });
}

function judged(kind: Awaited<ReturnType<typeof judgeBrandSite>>["kind"]) {
  return {
    kind,
    language: "en" as const,
    latencyMs: 1,
    model: "test",
    requestedModel: "test",
    state: "",
    usage: { inputTokens: 0, outputTokens: 0 },
  };
}

function siteAnswers(html = `<title>Fernwood Kilns</title><p>${SITE_TEXT}</p>`) {
  servePage(html, "text/html");
}

function siteRefuses() {
  vi.mocked(fetchPage).mockImplementation(async () => new PageResponse("", { status: 403 }));
}

function post(path: string, header: string, body: unknown) {
  return new Request(`https://api.zoonk.test${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", [header]: "secret" },
    method: "POST",
  });
}

function ask(domain: string) {
  return requestPage(
    post("/internal/brand-pages", BRAND_PAGES_SECRET_HEADER, { locale: "en", website: domain }),
  );
}

async function readSite(domain: string) {
  const organization = foundRow(
    await db.query.organizations.findFirst({ where: { domain }, with: { brandSite: true } }),
  );

  if (!organization.brandSite) {
    throw new Error("No page was made");
  }

  return { ...organization.brandSite, name: organization.name };
}

/** A page staff ask for before the company does, which is written whole. */
async function makeAhead(domain: string) {
  const organization = foundRow(
    await db
      .insert(tables.organizations)
      .values({
        domain,
        kind: "brand",
        name: domain,
        slug: `kiln-${randomUUID()}`,
        website: `https://${domain}`,
      })
      .returning(),
  );

  await db
    .insert(tables.brandSites)
    .values({
      languages: ["en"],
      organizationId: organization.id,
      previewKey: randomUUID(),
      prospectedAt: new Date(),
    });

  await startPages(
    post("/internal/brand-pages/start", FOLLOW_UP_SECRET_HEADER, {
      jobs: [{ language: "en", organizationId: organization.id }],
    }),
  );
}

/** The page once its run ended: a run's id is on the page from its first step. */
async function finished(domain: string, previousRunId: string | null = null) {
  await vi.waitFor(
    async () => {
      const { runId } = await readSite(domain);

      expect(runId).not.toBeNull();
      expect(runId).not.toBe(previousRunId);
    },
    { timeout: START_TIMEOUT_MS },
  );

  const { runId } = await readSite(domain);
  const run = getRun(runId ?? "");

  const failure = await run.returnValue.then(
    () => null,
    (error: unknown) => error,
  );

  return { failure, ...(await readSite(domain)) };
}

describe("Reading a company's website", () => {
  beforeEach(() => {
    vi.stubEnv("BRAND_PAGES_SECRET", "secret");
    vi.stubEnv("APP_FOLLOW_UP_SECRET", "secret");
    siteAnswers();
    vi.mocked(judgeBrandSite).mockReset().mockResolvedValue(judged("business"));
    vi.mocked(checkAcademyLines).mockReset().mockImplementation(keepEvery);
    // Its picture never comes, which takes no course off the page.
    vi.mocked(drawBrandCoursePicture).mockReset().mockRejectedValue(new Error("No picture"));

    vi.mocked(searchBrandSite)
      .mockReset()
      .mockResolvedValue(taskResult({ pages: [] }));

    vi.mocked(describeBrand).mockReset().mockResolvedValue(taskResult(COMPANY));
    vi.mocked(findOnBrandSite).mockReset().mockResolvedValue(taskResult(FOUND));
    vi.mocked(writeBrandAcademy).mockReset().mockResolvedValue(taskResult(ACADEMY));
  });

  it("stops once it knows the company, and writes nothing for its customers", async () => {
    const domain = `kiln${randomUUID()}.com`;
    const answers = await Promise.all([ask(domain), ask(`https://www.${domain}/shop`)]);
    const [first, second] = await Promise.all(answers.map((answer) => answer.json()));

    expect(second).toStrictEqual(first);

    const { failure, organizationId, ...site } = await finished(domain);

    expect(failure).toBeNull();
    expect(site).toMatchObject({ claimedAt: null, name: COMPANY.name, state: "found" });
    expect(describeBrand).toHaveBeenCalledOnce();
    expect(writeBrandAcademy).not.toHaveBeenCalled();

    await expect(
      db.query.organizations
        .findFirst({
          columns: { description: true },
          where: { id: organizationId },
          with: { brandPages: true, products: { columns: { name: true } } },
        })
        .then(foundRow),
    ).resolves.toStrictEqual({
      brandPages: [],
      description: COMPANY.line,
      products: [{ name: "Ember" }],
    });
  });

  it("names the company as its website does when the name isn't on it", async () => {
    const domain = `kiln${randomUUID()}.com`;

    vi.mocked(describeBrand).mockResolvedValue(taskResult({ ...COMPANY, name: "Harbor Clay" }));

    siteAnswers(
      `<title>Kilns</title><meta property="og:site_name" content="Fernwood Kilns"><p>${SITE_TEXT}</p>`,
    );

    await ask(domain);

    await expect(finished(domain)).resolves.toMatchObject({ name: "Fernwood Kilns" });
  });

  it("reads a site that refuses us through search, and one nobody can read can be asked for again", async () => {
    const [blocked, down] = [`kiln${randomUUID()}.com`, `kiln${randomUUID()}.com`];
    siteRefuses();

    vi.mocked(searchBrandSite).mockImplementation(async ({ domain }) =>
      taskResult({
        pages:
          domain === blocked
            ? [{ text: SITE_TEXT, title: "Fernwood Kilns", url: `https://${domain}/` }]
            : [],
      }),
    );

    await Promise.all([ask(blocked), ask(down)]);

    await expect(finished(blocked)).resolves.toMatchObject({ state: "found" });

    const unread = await finished(down);

    expect(unread).toMatchObject({ failure: null, state: "unreadable" });

    siteAnswers();
    const again = await ask(down);

    expect(again.status).toBe(200);

    await expect(finished(down, unread.runId)).resolves.toMatchObject({ state: "found" });
  });

  it("never leaves a website reading when its products can't be found, and the next ask finds them", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(findOnBrandSite).mockRejectedValue(new Error("Finder unavailable"));
    await ask(domain);

    const broken = await finished(domain);

    expect(broken.failure).not.toBeNull();
    expect(broken.state).toBe("unreadable");

    vi.mocked(findOnBrandSite).mockResolvedValue(taskResult(FOUND));
    await ask(domain);

    await expect(finished(domain, broken.runId)).resolves.toMatchObject({ state: "found" });
  });

  it("waits for proof on a personal site, and reads it when its claim's lost start is sent again", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(judgeBrandSite).mockResolvedValue(judged("person"));
    await ask(domain);

    const waiting = await finished(domain);

    expect(waiting.state).toBe("needsProof");
    expect(findOnBrandSite).not.toHaveBeenCalled();

    const { organizationId } = waiting;

    await db
      .update(tables.brandSites)
      .set({ claimedAt: new Date(), state: "reading" })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const jobs = [{ language: "en", organizationId }];

    const send = (header: string) =>
      startPages(post("/internal/brand-pages/start", header, { jobs }));

    await expect(send(BRAND_PAGES_SECRET_HEADER)).resolves.toMatchObject({ status: 401 });

    await Promise.all([send(FOLLOW_UP_SECRET_HEADER), send(FOLLOW_UP_SECRET_HEADER)]);

    await expect(finished(domain, waiting.runId)).resolves.toMatchObject({ state: "found" });

    expect(findOnBrandSite).toHaveBeenCalledOnce();
  });

  it("puts a page made ahead of its company up, and its courses arrive group by group", async () => {
    const domain = `kiln${randomUUID()}.com`;
    const classes = Promise.withResolvers<null>();

    vi.mocked(checkAcademyLines).mockImplementation(async (input) => {
      if (input.courses[0]?.title === "Fire for a whole class") {
        await classes.promise;
      }

      return keepEvery(input);
    });

    await makeAhead(domain);

    const { failure, organizationId, ...site } = await finished(domain);

    expect(failure).toBeNull();
    expect(site).toMatchObject({ name: FOUND.company, state: "ready" });
    expect(findOnBrandSite).toHaveBeenCalledOnce();

    const place = { language: "en", organizationId };

    const showsCourses = (titles: string[]) =>
      vi.waitFor(
        async () => {
          const { courses } = await getAcademy(place);

          expect(courses.map(({ title }) => title)).toStrictEqual(titles);
        },
        { timeout: START_TIMEOUT_MS },
      );

    // One group is up while another is still being checked.
    await showsCourses(["Why your pots crack"]);
    classes.resolve(null);
    await showsCourses(["Why your pots crack", "Fire for a whole class"]);

    await expect(getSitePage(place)).resolves.toMatchObject({
      example: ACADEMY.example,
      line: ACADEMY.promise,
    });

    await vi.waitFor(
      async () => {
        const writes = await db.query.academyWrites.findMany({
          where: { product: { organizationId } },
        });

        expect(writes).toMatchObject([{ status: "completed" }]);
      },
      { timeout: START_TIMEOUT_MS },
    );

    expect(writeBrandAcademy).toHaveBeenCalledOnce();
  }, 90_000);
});
