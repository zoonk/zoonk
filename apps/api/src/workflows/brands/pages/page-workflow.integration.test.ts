import { randomUUID } from "node:crypto";
import { POST as requestPage } from "@/app/internal/brand-pages/route";
import { POST as startPages } from "@/app/internal/brand-pages/start/route";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { searchBrandSite } from "@zoonk/ai/tasks/brands/search-brand-site";
import { saveWebsiteLook } from "@zoonk/core/brands/look/save-website-look";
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

vi.mock("@zoonk/ai/tasks/brands/describe-brand", async (original) => ({
  ...(await original<object>()),
  describeBrand: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/find-on-brand-site", () => ({ findOnBrandSite: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/search-brand-site", async (original) => ({
  ...(await original<object>()),
  searchBrandSite: vi.fn(),
}));

/** It draws the website in a browser, which these tests have none of. */
vi.mock("@zoonk/core/brands/look/save-website-look", () => ({ saveWebsiteLook: vi.fn() }));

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

const COMPANY = { line: "Kilns for potters who fire at home.", name: "Fernwood Kilns" };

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

    vi.mocked(searchBrandSite)
      .mockReset()
      .mockResolvedValue(taskResult({ pages: [] }));

    vi.mocked(describeBrand).mockReset().mockResolvedValue(taskResult(COMPANY));
    vi.mocked(findOnBrandSite).mockReset().mockResolvedValue(taskResult(FOUND));
    vi.mocked(saveWebsiteLook).mockReset().mockResolvedValue();
  });

  it("stops once it knows the company, for whoever typed its website to check", async () => {
    const domain = `kiln${randomUUID()}.com`;
    const answers = await Promise.all([ask(domain), ask(`https://www.${domain}/shop`)]);
    const [first, second] = await Promise.all(answers.map((answer) => answer.json()));

    expect(second).toStrictEqual(first);

    const { failure, organizationId, ...site } = await finished(domain);

    expect(failure).toBeNull();
    expect(site).toMatchObject({ claimedAt: null, name: COMPANY.name, state: "found" });
    expect(describeBrand).toHaveBeenCalledOnce();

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

  it("looks at the website while it reads it, and goes on without a look when that fails", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(saveWebsiteLook).mockRejectedValue(new Error("No browser"));
    await ask(domain);

    const { failure, organizationId, state } = await finished(domain);

    expect(failure).toBeNull();
    expect(state).toBe("found");
    expect(saveWebsiteLook).toHaveBeenCalledWith(organizationId);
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

    // It has a team by now, so what we read is their page, which only they see.
    await expect(finished(domain, waiting.runId)).resolves.toMatchObject({ state: "draft" });

    expect(findOnBrandSite).toHaveBeenCalledOnce();
  });

  it("puts a page made ahead of its company up in its website's words, with no course on it", async () => {
    const domain = `kiln${randomUUID()}.com`;
    await makeAhead(domain);

    const { failure, organizationId, ...site } = await finished(domain);

    expect(failure).toBeNull();
    expect(site).toMatchObject({ name: COMPANY.name, state: "ready" });
    expect(findOnBrandSite).toHaveBeenCalledOnce();

    await expect(getSitePage({ language: "en", organizationId })).resolves.toStrictEqual({
      line: COMPANY.line,
    });

    await expect(
      db.$count(tables.courses, eq(tables.courses.organizationId, organizationId)),
    ).resolves.toBe(0);
  });
});
