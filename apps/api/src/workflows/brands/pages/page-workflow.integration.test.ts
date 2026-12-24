import { randomUUID } from "node:crypto";
import { POST as requestPage } from "@/app/internal/brand-pages/route";
import { POST as startPages } from "@/app/internal/brand-pages/start/route";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { judgeBrandExplorer } from "@zoonk/ai/tasks/brands/check-brand-explorer";
import { describeBrand } from "@zoonk/ai/tasks/brands/describe-brand";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { searchBrandSite } from "@zoonk/ai/tasks/brands/search-brand-site";
import { writeBrandExplorer } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { writeBrandPage } from "@zoonk/ai/tasks/brands/write-brand-page";
import { getSitePage } from "@zoonk/core/brands/sites/get-site";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { prisma } from "@zoonk/db";
import { BRAND_PAGES_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { Response as PageResponse, fetch as fetchPage } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", async (original) => ({
  ...(await original<object>()),
  judgeBrandSite: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/check-brand-explorer", async (original) => ({
  ...(await original<object>()),
  judgeBrandExplorer: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/describe-brand", async (original) => ({
  ...(await original<object>()),
  describeBrand: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/find-on-brand-site", async (original) => ({
  ...(await original<object>()),
  findOnBrandSite: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/search-brand-site", async (original) => ({
  ...(await original<object>()),
  searchBrandSite: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/write-brand-explorer", async (original) => ({
  ...(await original<object>()),
  writeBrandExplorer: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/write-brand-page", async (original) => ({
  ...(await original<object>()),
  writeBrandPage: vi.fn(),
}));

/** A file's first run also loads the workflow bundle, up to 15 s on a busy machine. */
const START_TIMEOUT_MS = 25_000;

const SITE_TEXT = `Fernwood Kilns makes the Ember kiln for home potters. ${"Fire clay evenly at home. ".repeat(20)}`;

const WORDS = {
  customersKnow: "",
  example: "glaze a bowl evenly",
  lessons: ["Why pots crack in the kiln"],
  name: "Fernwood Kilns",
  problems: ["Stop my pots cracking in the kiln"],
  products: [
    {
      customersKnow: "",
      line: "Fires clay evenly at home.",
      name: "Ember",
      quote: "Ember kiln for home potters",
      uses: ["Fire a first bowl"],
    },
  ],
  question: "What do you want to make with clay?",
};

const COMPANY = { line: "Kilns for potters who fire at home.", name: "Fernwood Kilns" };

const OFFERED = {
  customersGet: "A kiln they own.",
  products: [
    {
      customersKnow: "",
      lines: { en: "A small kiln for a home studio." },
      name: "Ember",
      quote: "Ember kiln for home potters",
    },
    // Its website never says so, which is all that keeps an invented product out.
    {
      customersKnow: "",
      lines: { en: "A glaze that never runs." },
      name: "Nightfall",
      quote: "Nightfall glaze for every clay",
    },
  ],
};

const PIECE = {
  bars: [{ label: "Cracked pots", levels: [80, 40, 10] }],
  control: { label: "Drying time", stops: ["One day", "Three days", "A week"] },
  customer: "A home potter",
  ideas: [],
  says: ["Most crack", "Some crack", "Few crack"],
  start: 0,
  subject: "What happens",
  title: "Dry it longer",
};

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
  vi.mocked(fetchPage).mockImplementation(
    async () => new PageResponse(html, { headers: { "content-type": "text/html" } }),
  );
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
  const organization = await prisma.organization.findUniqueOrThrow({
    include: { brandSite: true },
    where: { domain },
  });

  if (!organization.brandSite) {
    throw new Error("No page was made");
  }

  return { ...organization.brandSite, name: organization.name };
}

/** A page staff ask for before the company does, which is written whole. */
async function makeAhead(domain: string) {
  const organization = await prisma.organization.create({
    data: {
      brandSite: {
        create: { languages: ["en"], previewKey: randomUUID(), prospectedAt: new Date() },
      },
      domain,
      kind: "brand",
      name: domain,
      slug: `kiln-${randomUUID()}`,
      website: `https://${domain}`,
    },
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
    vi.mocked(judgeBrandExplorer).mockReset().mockResolvedValue("fits");
    vi.mocked(describeBrand).mockReset().mockResolvedValue(taskResult(COMPANY));
    vi.mocked(findOnBrandSite).mockReset().mockResolvedValue(taskResult(OFFERED));

    vi.mocked(searchBrandSite)
      .mockReset()
      .mockResolvedValue(taskResult({ pages: [] }));

    vi.mocked(writeBrandExplorer).mockReset().mockResolvedValue(taskResult(PIECE));
    vi.mocked(writeBrandPage).mockReset().mockResolvedValue(taskResult(WORDS));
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
    expect(writeBrandPage).not.toHaveBeenCalled();

    await expect(
      prisma.organization.findUniqueOrThrow({
        select: { brandPages: true, description: true, products: { select: { name: true } } },
        where: { id: organizationId },
      }),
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

  it("never leaves a website reading when a call fails, and the next ask reads it", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(findOnBrandSite).mockRejectedValue(new Error("Finder unavailable"));
    await ask(domain);

    const broken = await finished(domain);

    expect(broken.failure).not.toBeNull();
    expect(broken.state).toBe("unreadable");

    vi.mocked(findOnBrandSite).mockResolvedValue(taskResult(OFFERED));
    await ask(domain);

    await expect(finished(domain, broken.runId)).resolves.toMatchObject({ state: "found" });
  });

  it("waits for proof on a personal site, and reads it when its claim's lost start is sent again", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(judgeBrandSite).mockResolvedValue(judged("person"));
    await ask(domain);

    const waiting = await finished(domain);

    expect(waiting.state).toBe("needsProof");
    expect(describeBrand).not.toHaveBeenCalled();

    const { organizationId } = waiting;

    await prisma.brandSite.update({
      data: { claimedAt: new Date(), state: "reading" },
      where: { organizationId },
    });

    const jobs = [{ language: "en", organizationId }];

    const send = (header: string) =>
      startPages(post("/internal/brand-pages/start", header, { jobs }));

    await expect(send(BRAND_PAGES_SECRET_HEADER)).resolves.toMatchObject({ status: 401 });

    await Promise.all([send(FOLLOW_UP_SECRET_HEADER), send(FOLLOW_UP_SECRET_HEADER)]);

    await expect(finished(domain, waiting.runId)).resolves.toMatchObject({ state: "found" });

    expect(describeBrand).toHaveBeenCalledOnce();
  });

  it("writes a page made ahead of its company, still ready when its piece breaks", async () => {
    const domain = `kiln${randomUUID()}.com`;
    vi.mocked(judgeBrandExplorer).mockRejectedValue(new Error("Judge unavailable"));
    await makeAhead(domain);

    const { failure, organizationId, ...site } = await finished(domain);

    expect(failure).toBeNull();
    expect(site).toMatchObject({ name: WORDS.name, state: "ready" });
    expect(describeBrand).not.toHaveBeenCalled();

    await expect(getSitePage({ language: "en", organizationId })).resolves.toMatchObject({
      piece: null,
      question: WORDS.question,
      starters: [{ title: WORDS.problems[0] }],
    });
  });
});
