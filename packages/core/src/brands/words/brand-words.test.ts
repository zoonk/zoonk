import { randomUUID } from "node:crypto";
import { describeCoursePictures } from "@zoonk/ai/tasks/brands/describe-course-pictures";
import { describeProduct } from "@zoonk/ai/tasks/brands/describe-product";
import { organizeAcademy } from "@zoonk/ai/tasks/brands/organize-academy";
import { translateAcademy } from "@zoonk/ai/tasks/brands/translate-academy";
import { type BrandSite, type Course, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  brandFixture,
  brandTopicFixture,
  productFixture,
  productUseFixture,
} from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { describePictures } from "./describe-pictures";
import { findBrandLinks, giveUpOnLinks } from "./find-links";
import { organizeTopics, takeTopicWork } from "./organize-topics";
import { oweProductWords, oweTopics } from "./owe-words";
import { listBrandsOwedWords, settleProduct, takePictures, takeProducts } from "./owed-words";
import { listPageLanguages } from "./page-languages";
import {
  describeProductWords,
  findProductWork,
  translateProductWords,
} from "./write-product-words";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

const PAGES = "Papertrail sends an invoice in a minute and reminds your customer before it's due.";

/** What every mocked call returns: core reads its data alone. */
function toRun<Result>(data: unknown): Result {
  const provenance = generatedProvenance({ generatedAt: new Date() });
  return { data, provenance } as Result;
}

type Run<Task extends (...args: never[]) => unknown> = Awaited<ReturnType<Task>>;

async function company({ site }: { site?: Partial<BrandSite> } = {}) {
  const { organization, product } = await brandSiteFixture({ site });
  const organizationId = organization.id;
  await db.transaction((tx) => oweTopics(tx, organizationId));
  await db.transaction((tx) => oweProductWords(tx, { id: product.id }));
  const source = await sourceFixture({ extractedText: PAGES, visibility: "public" });

  await db
    .update(tables.products)
    .set({ websiteSourceId: source.id })
    .where(eq(tables.products.id, product.id));

  const place = async (title: string, course: Pick<Partial<Course>, "brandTopicId"> = {}) => {
    const row = await courseFixture({ isPublished: false, organizationId, title, ...course });

    await db
      .insert(tables.academyCourses)
      .values({
        courseId: row.id,
        kind: "idea",
        language: "en",
        line: `${title}, given away.`,
        plan: [],
        position: 0,
        productId: product.id,
      });

    return row.id;
  };

  return { organizationId, place, product };
}

const topicOf = (id: string) =>
  db.query.courses
    .findFirst({ where: { id }, with: { brandTopic: { with: { words: true } } } })
    .then(foundRow)
    .then(({ brandTopic }) => brandTopic);

function organizer(topics: Run<typeof organizeAcademy>["data"]["topics"]) {
  vi.mocked(organizeAcademy).mockResolvedValue(toRun({ topics }));
}

async function organize(organizationId: string) {
  const owedAt = await takeTopicWork(organizationId);

  if (owedAt) {
    await organizeTopics({ organizationId, owedAt, runId: randomUUID() });
  }

  return owedAt !== null;
}

describe("Putting a page's courses on topics", () => {
  it("files Zoonk's own course before its details are written", async () => {
    const { id } = await brandFixture();
    await db.transaction((tx) => oweTopics(tx, id));
    const product = await productFixture({ organizationId: id });

    const course = await courseFixture({
      description: null,
      isPublished: true,
      organizationId: id,
      productId: product.id,
    });

    organizer([{ courses: [0], existing: null, names: { en: "First steps" } }]);

    await expect(organize(id)).resolves.toBe(true);

    await expect(topicOf(course.id)).resolves.toMatchObject({
      words: [{ language: "en", name: "First steps" }],
    });
  });

  it("files what's on none, keeps the company's own names, and does it once", async () => {
    const { organizationId, place } = await company({ site: { languages: ["en", "pt"] } });
    const kept = await brandTopicFixture({ organizationId, words: { en: "Getting paid" } });
    const filed = await place("Ask for a deposit", { brandTopicId: kept.id });
    const [late, year] = [await place("Chase a late payer"), await place("Close the year")];

    vi.mocked(organizeAcademy).mockImplementation(async ({ courses, languages, topics }) => {
      expect(languages).toStrictEqual(["en", "pt"]);
      expect(topics).toMatchObject([{ courses: ["Ask for a deposit"] }]);

      const indexOf = (title: string) => courses.findIndex((course) => course.title === title);

      return toRun({
        topics: [
          {
            courses: [indexOf("Chase a late payer")],
            existing: 0,
            names: { en: "Renamed by a model", pt: "Receber" },
          },
          {
            courses: [indexOf("Close the year")],
            existing: null,
            names: { en: "Taxes", pt: "Impostos" },
          },
        ],
      });
    });

    await expect(organize(organizationId)).resolves.toBe(true);

    await expect(topicOf(late)).resolves.toMatchObject({
      id: kept.id,
      words: expect.arrayContaining([
        expect.objectContaining({ language: "en", name: "Getting paid" }),
        expect.objectContaining({ language: "pt", name: "Receber" }),
      ]),
    });

    await expect(topicOf(year)).resolves.toMatchObject({
      position: 1,
      words: expect.arrayContaining([
        expect.objectContaining({ language: "pt", name: "Impostos" }),
      ]),
    });

    await expect(topicOf(filed)).resolves.toMatchObject({ id: kept.id });
    await expect(organize(organizationId)).resolves.toBe(false);
  });

  it("stops after three runs that failed, until another course is added", async () => {
    const { organizationId, place } = await company();
    await place("Ask for a deposit");
    vi.mocked(organizeAcademy).mockRejectedValue(new Error("busy"));

    for (let run = 0; run < 3; run += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One day after another.
      await expect(organize(organizationId)).rejects.toThrow("busy");
    }

    await expect(organize(organizationId)).resolves.toBe(false);

    organizer([{ courses: [0], existing: null, names: { en: "Deposits" } }]);
    await db.transaction((tx) => oweTopics(tx, organizationId));

    await expect(organize(organizationId)).resolves.toBe(true);
  });

  it("stops for the day however often a company adds courses, and keeps them owed", async () => {
    const { organizationId, place } = await company();
    organizer([{ courses: [0], existing: null, names: { en: "Deposits" } }]);
    const runs: boolean[] = [];

    for (let added = 0; added < 8; added += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One course after another.
      await place(`Course ${added}`);
      // oxlint-disable-next-line no-await-in-loop -- Each write owes its course a topic.
      await db.transaction((tx) => oweTopics(tx, organizationId));
      // oxlint-disable-next-line no-await-in-loop -- Each run follows its course.
      runs.push(await organize(organizationId));
    }

    expect(runs.filter(Boolean)).toHaveLength(6);

    await expect(
      db.query.organizations.findFirst({ where: { id: organizationId } }),
    ).resolves.toMatchObject({ topicAttempts: 0, topicsOwedAt: expect.any(Date) });
  });

  it("leaves owed a course whose topic the company took off while it was read", async () => {
    const { organizationId, place } = await company();
    const topic = await brandTopicFixture({ organizationId });
    const course = await place("Ask for a deposit");

    vi.mocked(organizeAcademy).mockImplementation(async () => {
      await db.delete(tables.brandTopics).where(eq(tables.brandTopics.id, topic.id));
      return toRun({ topics: [{ courses: [0], existing: 0, names: { en: "Getting paid" } }] });
    });

    await organize(organizationId);

    await expect(topicOf(course)).resolves.toBeNull();
    await expect(takeTopicWork(organizationId)).resolves.toBeInstanceOf(Date);
  });

  it("leaves owed a course that came while the others were read", async () => {
    const { organizationId, place } = await company();
    await place("Ask for a deposit");
    const owedAt = await takeTopicWork(organizationId);

    vi.mocked(organizeAcademy).mockImplementation(async () => {
      await place("Close the year");
      await db.transaction((tx) => oweTopics(tx, organizationId));
      return toRun({ topics: [{ courses: [0], existing: null, names: { en: "Deposits" } }] });
    });

    await organizeTopics({ organizationId, owedAt: owedAt ?? new Date(), runId: randomUUID() });

    await expect(takeTopicWork(organizationId)).resolves.toBeInstanceOf(Date);
  });
});

function describer({ about = "It works on a phone." }: { about?: string } = {}) {
  vi.mocked(describeProduct).mockImplementation(async ({ languages, topics }) => {
    const said = <Words>(words: Words) =>
      Object.fromEntries(languages.map((language) => [language, words]));

    return toRun({
      uses: [
        {
          quote: "reminds your customer before it's due",
          topic: topics.length > 0 ? 0 : null,
          words: said({ line: "It reminds your customer.", title: "Get paid on time" }),
        },
        {
          quote: "files your taxes",
          topic: null,
          words: said({ line: "It files them.", title: "File your taxes" }),
        },
        {
          quote: "sends an invoice in a minute",
          topic: null,
          words: said({ line: "Only $5 a month.", title: "Send an invoice" }),
        },
      ],
      words: said({ about, line: "An app that sends invoices." }),
    });
  });
}

const readProduct = (id: string) =>
  db.query.products
    .findFirst({ where: { id }, with: { uses: { with: { words: true } }, words: true } })
    .then(foundRow);

const inPt = <Row extends { language: string }>(rows: Row[]) =>
  rows.find(({ language }) => language === "pt");

describe("Writing what a product's page says", () => {
  it("keeps only the uses its pages hold, on the topic that teaches them", async () => {
    const { organizationId, place, product } = await company();
    const topic = await brandTopicFixture({ organizationId });
    await place("Ask for a deposit", { brandTopicId: topic.id });
    describer();

    await expect(findProductWork(product.id)).resolves.toStrictEqual({ kind: "describe" });

    await describeProductWords({ productId: product.id, runId: randomUUID() });

    await expect(readProduct(product.id)).resolves.toMatchObject({
      uses: [{ topicId: topic.id, words: [{ language: "en", title: "Get paid on time" }] }],
      words: [{ about: "It works on a phone.", line: "An app that sends invoices." }],
    });

    await expect(findProductWork(product.id)).resolves.toBeNull();
  });

  it("never writes over what the company wrote, before or meanwhile", async () => {
    const { product } = await company({ site: { languages: ["en", "pt"] } });

    await db
      .update(tables.productWords)
      .set({ editedAt: new Date(), line: "Our own words." })
      .where(eq(tables.productWords.productId, product.id));

    await productUseFixture({ productId: product.id, title: "Our own use" });
    describer();
    await describeProductWords({ productId: product.id, runId: randomUUID() });

    const written = await readProduct(product.id);

    expect(written.uses).toMatchObject([{ words: [{ title: "Our own use" }] }]);

    expect(written.words).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ about: null, language: "en", line: "Our own words." }),
        expect.objectContaining({ language: "pt", line: "An app that sends invoices." }),
      ]),
    );
  });

  it("follows what the page says now in a language it gets later", async () => {
    const { product } = await company({ site: { languages: ["en", "pt"] } });

    await db
      .update(tables.productWords)
      .set({ about: "About it.", editedAt: new Date() })
      .where(eq(tables.productWords.productId, product.id));

    await productUseFixture({ line: "One line.", productId: product.id, title: "First use" });
    await productUseFixture({ position: 1, productId: product.id, title: "Second use" });

    vi.mocked(translateAcademy).mockImplementation(async ({ lines }) =>
      toRun({ lines: lines.map(({ kind, text }) => `${kind}: ${text}`) }),
    );

    const work = await findProductWork(product.id);

    expect(work).toStrictEqual({ from: "en", kind: "translate", languages: ["pt"] });

    await translateProductWords({
      from: "en",
      language: "pt",
      productId: product.id,
      runId: randomUUID(),
    });

    const { uses, words } = await readProduct(product.id);

    expect(inPt(words)).toMatchObject({
      about: "about: About it.",
      line: "product: Sends an invoice in a minute.",
    });

    expect(uses.map((use) => inPt(use.words))).toMatchObject([
      { line: "useLine: One line.", title: "use: First use" },
      { line: null, title: "use: Second use" },
    ]);

    await expect(findProductWork(product.id)).resolves.toBeNull();
  });

  it("waits for the page's topics, and goes on without them once they failed three times", async () => {
    const { organizationId, place, product } = await company();
    await place("Ask for a deposit");
    vi.mocked(organizeAcademy).mockRejectedValue(new Error("busy"));

    for (let run = 0; run < 3; run += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One day after another.
      await expect(takeProducts(organizationId)).resolves.toStrictEqual([]);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(organize(organizationId)).rejects.toThrow("busy");
    }

    await expect(takeProducts(organizationId)).resolves.toMatchObject([{ productId: product.id }]);
  });

  it("waits for a product's courses, then takes it once", async () => {
    const { organizationId, product } = await company();

    await db
      .insert(tables.academyWrites)
      .values({ language: "en", productId: product.id, status: "running" });

    await expect(takeProducts(organizationId)).resolves.toStrictEqual([]);

    await db
      .update(tables.academyWrites)
      .set({ status: "completed" })
      .where(eq(tables.academyWrites.productId, product.id));

    const [taken] = await takeProducts(organizationId);

    expect(taken).toMatchObject({ productId: product.id });

    await settleProduct(foundRow(taken));

    await expect(takeProducts(organizationId)).resolves.toStrictEqual([]);
  });
});

describe("Giving a page's courses the pictures they lack", () => {
  it("asks only for cards without one, and stops after three tries", async () => {
    const { organizationId, place } = await company();
    const [bare, chosen, hidden] = [await place("One"), await place("Two"), await place("Three")];

    await db
      .update(tables.courses)
      .set({ imageUrl: "https://example.com/chosen.webp" })
      .where(eq(tables.courses.id, chosen));

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(eq(tables.academyCourses.courseId, hidden));

    vi.mocked(describeCoursePictures).mockResolvedValue(toRun({ pictures: ["a dented bell"] }));

    await expect(takePictures(organizationId)).resolves.toStrictEqual([bare]);

    // Someone chose one for the second course after the run took them.
    await expect(
      describePictures({ courseIds: [bare, chosen], organizationId, runId: randomUUID() }),
    ).resolves.toStrictEqual([{ courseId: bare, picture: "a dented bell" }]);

    await expect(takePictures(organizationId)).resolves.toStrictEqual([bare]);
    await expect(takePictures(organizationId)).resolves.toStrictEqual([bare]);
    await expect(takePictures(organizationId)).resolves.toStrictEqual([]);
  });
});

describe(findBrandLinks, () => {
  const page = `<title>Papertrail</title><a href="https://x.com/papertrail">X</a>
    <a href="https://x.com/share?url=papertrail">Share</a>`;

  it("keeps the brand's accounts, and never looks again or over the company's choice", async () => {
    const domain = `papertrail-${randomUUID()}.com`;
    const website = `https://${domain}/`;
    const { id } = await brandFixture({ domain, website });

    vi.mocked(fetch).mockImplementation(async () =>
      Object.defineProperty(
        new PageResponse(page, { headers: { "content-type": "text/html" } }),
        "url",
        { value: website },
      ),
    );

    await findBrandLinks(id);
    const found = await db.query.organizations.findFirst({ where: { id } });

    expect(found?.links).toStrictEqual(["https://x.com/papertrail"]);

    await giveUpOnLinks(id);

    await expect(db.query.organizations.findFirst({ where: { id } })).resolves.toMatchObject({
      links: ["https://x.com/papertrail"],
    });
  });
});

const isListed = async (id: string) => (await listBrandsOwedWords()).includes(id);

async function zoonkBrand() {
  const { id } = await brandFixture({ links: [] });
  await db.transaction((tx) => oweTopics(tx, id));
  const product = await productFixture({ organizationId: id });

  await courseFixture({
    description: "Learn it.",
    isPublished: true,
    organizationId: id,
    productId: product.id,
    title: "Learn it",
    visibility: "public",
  });

  return id;
}

describe(listPageLanguages, () => {
  it("reads a brand no company set up in every language of the app", async () => {
    const { id } = await brandFixture();

    await expect(listPageLanguages(id)).resolves.toStrictEqual([...SUPPORTED_LOCALES]);
  });
});

describe(listBrandsOwedWords, () => {
  it("lists a page people can open, claimed or not, until nothing's owed", async () => {
    // Only these brands owe anything, since a sweep takes a few a day.
    await db.update(tables.organizations).set({ links: [], topicsOwedAt: null });
    await db.update(tables.products).set({ wordsOwedAt: null });

    const [{ organizationId, product }, unclaimed] = [await company(), await zoonkBrand()];
    const hidden = await company({ site: { claimedAt: null } });
    const down = await company({ site: { removedAt: new Date() } });

    await expect(isListed(organizationId)).resolves.toBe(true);
    await expect(isListed(unclaimed)).resolves.toBe(true);
    await expect(isListed(hidden.organizationId)).resolves.toBe(false);
    await expect(isListed(down.organizationId)).resolves.toBe(false);

    await db
      .update(tables.organizations)
      .set({ links: [] })
      .where(eq(tables.organizations.id, organizationId));

    await db
      .update(tables.products)
      .set({ wordsOwedAt: null })
      .where(eq(tables.products.id, product.id));

    await expect(isListed(organizationId)).resolves.toBe(false);
  });

  it("lists a page whose topics lack a name in a language it's in, and no page that lacks none", async () => {
    const { organizationId, place, product } = await company({ site: { languages: ["en", "pt"] } });
    const words = { en: "Getting paid" };
    const topic = await brandTopicFixture({ organizationId, words });
    const courseId = await place("Collect a deposit", { brandTopicId: topic.id });

    await Promise.all([
      db
        .update(tables.courses)
        .set({ imageUrl: "https://example.org/cover.png" })
        .where(eq(tables.courses.id, courseId)),
      db
        .update(tables.organizations)
        .set({ links: [] })
        .where(eq(tables.organizations.id, organizationId)),
      db
        .update(tables.products)
        .set({ wordsOwedAt: null })
        .where(eq(tables.products.id, product.id)),
    ]);

    vi.mocked(organizeAcademy).mockRejectedValueOnce(new Error("busy"));

    await expect(organize(organizationId)).rejects.toThrow("busy");
    await expect(isListed(organizationId)).resolves.toBe(true);

    await db
      .insert(tables.brandTopicWords)
      .values({ language: "pt", name: "Receber", topicId: topic.id });

    await expect(organize(organizationId)).resolves.toBe(false);
    await expect(isListed(organizationId)).resolves.toBe(false);
  });
});
