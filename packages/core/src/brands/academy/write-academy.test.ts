import { randomUUID } from "node:crypto";
import { checkAcademyLines } from "@zoonk/ai/tasks/brands/check-academy-lines";
import { translateAcademy as translateLines } from "@zoonk/ai/tasks/brands/translate-academy";
import {
  type BrandAcademyCourse,
  writeBrandAcademy,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { findOrCreateProductCourse } from "../../library/products/product-course";
import { getBrandProfile } from "../directory/get-brand-profile";
import { setBrandLanguage } from "../pages/manage";
import {
  checkAcademyGroup,
  draftAcademy,
  placeAcademy,
  publishAcademyGroup,
} from "./draft-academy";
import { getAcademy } from "./get-academy";
import { endAcademyWork, listOwedAcademies, oweAcademy, takeAcademyWork } from "./owe-academy";
import { saveTranslatedAcademy, translateAcademy } from "./translate-academy";

const PROVENANCE = generatedProvenance({ generatedAt: new Date() });

const TEAM_ONLY = "zebra-payroll-secret";
const HELP = "Reminders go out three days before an invoice is due.";

/** What every mocked call returns: core reads its data and provenance alone. */
function toRun<Result>(data: unknown): Result {
  return { data, provenance: { ...PROVENANCE, runId: randomUUID() } } as Result;
}

type Run<Task extends (...args: never[]) => unknown> = Awaited<ReturnType<Task>>;

function course(input: Partial<BrandAcademyCourse> & { product: string; title: string }) {
  return {
    lessons: [
      { does: null, title: `Start: ${input.title}` },
      { does: { part: "Reminds them", quote: HELP }, title: `Finish: ${input.title}` },
    ],
    line: `${input.title}, given away.`,
    picture: "an envelope",
    question: null,
    ...input,
  };
}

function mockWriter(courses: ReturnType<typeof course>[]) {
  vi.mocked(writeBrandAcademy).mockImplementation(async () =>
    toRun<Run<typeof writeBrandAcademy>>({
      customers: [],
      example: "get paid sooner",
      howTo: [],
      operated: [],
      promise: "Invoices, and how to get them paid.",
      shelves: [{ courses, for: "Freelancers" }],
    }),
  );

  vi.mocked(checkAcademyLines).mockImplementation(async ({ courses: read }) =>
    toRun<Run<typeof checkAcademyLines>>({
      courses: read.map((_, index) => ({ line: "", number: index + 1, verdict: "keep", why: "" })),
    }),
  );
}

async function addDocument({
  audience = "public",
  organizationId,
  text,
  title,
}: {
  audience?: "public" | "team";
  organizationId: string;
  text: string;
  title: string;
}) {
  const source = await sourceFixture({ extractedText: text, visibility: "public" });

  const { id: documentId } = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ audience, organizationId, origin: "upload", state: "ready", title })
      .returning(),
  );

  await db.insert(tables.brandDocumentSources).values({ documentId, sourceId: source.id });
}

async function company({ languages = ["en"] }: { languages?: string[] } = {}) {
  const { organization, owner, page, product } = await brandSiteFixture({ site: { languages } });
  const organizationId = organization.id;
  await db.update(tables.brandPages).set({ example: "" }).where(eq(tables.brandPages.id, page.id));
  await addDocument({ organizationId, text: HELP, title: "Help guide" });

  const owe = () =>
    db.transaction((tx) => oweAcademy(tx, { organizationId, productIds: [product.id] }));

  return { brandSlug: organization.slug, organizationId, owe, owner, product };
}

/** The job as its workflow runs it, without its pictures. Null when nothing was owed. */
async function write(organizationId: string) {
  const runId = randomUUID();
  const [work] = await takeAcademyWork({ organizationId, runId, wants: "main" });
  const draft = work && (await draftAcademy({ organizationId, runId, work }));

  if (!work) {
    return null;
  }

  const { language } = work;

  if (!draft) {
    await endAcademyWork({ language, organizationId, productIds: [], runId });
    return null;
  }

  const groups = await placeAcademy({ draft, language, organizationId });

  await Promise.all(
    groups.map(async (group) => {
      const checked = await checkAcademyGroup({ draft, group, organizationId, runId });
      await publishAcademyGroup({ draft, group: checked, language, organizationId });
    }),
  );

  await endAcademyWork({
    language,
    organizationId,
    productIds: draft.products.map(({ id }) => id),
    runId,
  });

  return draft;
}

async function listCourses({
  language = "en",
  organizationId,
}: {
  language?: string;
  organizationId: string;
}) {
  const { shelves } = await getAcademy({ language, organizationId });
  return shelves.flatMap((shelf) => shelf.courses);
}

describe("writing a company's academy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads what the company shared for its customers, and never its team's documents", async () => {
    const { organizationId, owe, product } = await company();

    await addDocument({
      audience: "team",
      organizationId,
      text: TEAM_ONLY,
      title: "Team handbook",
    });

    mockWriter([course({ product: product.name, title: "Get paid on time" })]);
    await owe();
    await write(organizationId);

    const read = JSON.stringify(vi.mocked(writeBrandAcademy).mock.calls);

    expect(read).toContain(HELP);
    expect(read).toContain("Help guide");
    expect(read).not.toContain(TEAM_ONLY);

    await expect(listCourses({ organizationId })).resolves.toMatchObject([
      { source: { kind: "document", name: "Help guide" }, title: "Get paid on time" },
    ]);
  });

  it("starts from what customers asked, and leads whoever asked it to that course", async () => {
    const { organizationId, owe, product } = await company();

    await db
      .delete(tables.brandProblems)
      .where(eq(tables.brandProblems.organizationId, organizationId));

    const asked = foundRow(
      await db
        .insert(tables.brandProblems)
        .values({
          answerable: false,
          identityKey: randomUUID(),
          language: "en",
          organizationId,
          summary: "Clients pay late.",
          ticketCount: 9,
          title: "Chase a client who pays late",
        })
        .returning(),
    );

    mockWriter([
      course({ product: product.name, question: 1, title: "The client who never pays" }),
      course({ product: product.name, title: "Number your invoices" }),
    ]);

    await owe();
    await write(organizationId);

    expect(vi.mocked(writeBrandAcademy).mock.lastCall?.[0].questions).toStrictEqual([asked.title]);

    const [first, second] = await listCourses({ organizationId });

    expect(first?.source).toStrictEqual({ kind: "question" });
    expect(second?.source?.kind).toBe("document");

    await expect(
      db.query.brandProblems.findFirst({ where: { id: asked.id } }),
    ).resolves.toMatchObject({ answerable: true, courseId: first?.id });
  });

  it("pays once for a product taken, undone and taken again, and tries again what failed", async () => {
    const { organizationId, owe, product } = await company();
    mockWriter([course({ product: product.name, title: "Get paid on time" })]);

    await expect(owe()).resolves.toBe(true);

    // Two runs at once: one takes the work, the other finds none.
    const [one, other] = await Promise.all(
      [randomUUID(), randomUUID()].map((runId) =>
        takeAcademyWork({ organizationId, runId, wants: "main" }),
      ),
    );

    expect([...(one ?? []), ...(other ?? [])]).toHaveLength(1);

    await db
      .update(tables.academyWrites)
      .set({ status: "failed" })
      .where(eq(tables.academyWrites.productId, product.id));

    await expect(write(organizationId)).resolves.toBeNull();
    await expect(owe()).resolves.toBe(true);

    await write(organizationId);

    await expect(owe()).resolves.toBe(false);
    await expect(write(organizationId)).resolves.toBeNull();

    expect(vi.mocked(writeBrandAcademy)).toHaveBeenCalledOnce();
  });

  it("writes for a company without a plan only a few times a day, however its products come back", async () => {
    const { organizationId, owe, product } = await company();

    const takeAgain = async () => {
      await db
        .update(tables.academyWrites)
        .set({ status: "failed" })
        .where(eq(tables.academyWrites.productId, product.id));

      await owe();
      return takeAcademyWork({ organizationId, runId: randomUUID(), wants: "main" });
    };

    await owe();
    const taken = [await takeAgain(), await takeAgain(), await takeAgain(), await takeAgain()];

    expect(taken.map((work) => work.length)).toStrictEqual([1, 1, 1, 0]);

    // It waits for a day with room, so the page still gets it.
    await expect(
      db.query.academyWrites.findFirst({ where: { language: "en", productId: product.id } }),
    ).resolves.toMatchObject({ status: "pending" });
  });

  it("still owes a product its courses when it left the page before they were written", async () => {
    const { organizationId, owe, product } = await company();
    mockWriter([course({ product: product.name, title: "Get paid on time" })]);
    await owe();
    const runId = randomUUID();
    const [work] = await takeAcademyWork({ organizationId, runId, wants: "main" });

    const isOn = (archivedAt: Date | null) =>
      db
        .update(tables.products)
        .set({ archivedAt })
        .where(eq(tables.products.id, product.id))
        .returning()
        .then(foundRow);

    await isOn(new Date());

    const draft = work && (await draftAcademy({ organizationId, runId, work }));

    expect(draft).toBeNull();

    await endAcademyWork({ language: "en", organizationId, productIds: [], runId });
    await isOn(null);
    await owe();
    await write(organizationId);

    await expect(listCourses({ organizationId })).resolves.toMatchObject([
      { title: "Get paid on time" },
    ]);
  });

  it("starts in the daily sweep what a lost start left owed, and never a page taken down", async () => {
    const { organizationId, owe } = await company();
    await owe();
    const tomorrow = new Date(Date.now() + 86_400_000);

    await expect(listOwedAcademies()).resolves.not.toContain(organizationId);
    await expect(listOwedAcademies(tomorrow)).resolves.toContain(organizationId);

    await db
      .update(tables.academyWrites)
      .set({ createdAt: new Date(Date.now() - 86_400_000) })
      .where(matching.academyWrites({ product: { organizationId } }));

    await takeAcademyWork({ organizationId, runId: randomUUID(), wants: "main" });
    const { writing } = await getAcademy({ language: "en", organizationId });

    // An open page watches for the courses from when they were taken up, not first owed.
    expect(Date.now() - Date.parse(writing.startedAt ?? "")).toBeLessThan(MS_PER_MINUTE);

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(listOwedAcademies(tomorrow)).resolves.not.toContain(organizationId);

    await expect(
      takeAcademyWork({ organizationId, runId: randomUUID(), wants: "main" }),
    ).resolves.toStrictEqual([]);
  });

  it("shows the same courses, in the same places, in the page's other languages", async () => {
    const { organizationId, owe, product } = await company({ languages: ["en", "pt"] });

    mockWriter([
      course({ product: product.name, title: "Get paid on time" }),
      course({ product: product.name, title: "Number your invoices" }),
    ]);

    vi.mocked(translateLines).mockImplementation(async ({ lines }) =>
      toRun<Run<typeof translateLines>>({ lines: lines.map(({ text }) => `PT ${text}`) }),
    );

    await owe();
    const runId = randomUUID();

    // Nothing to translate until the main language is written.
    await expect(
      takeAcademyWork({ organizationId, runId, wants: "others" }),
    ).resolves.toStrictEqual([]);

    await write(organizationId);
    const [work] = await takeAcademyWork({ organizationId, runId, wants: "others" });

    if (!work) {
      throw new Error("The translation isn't owed.");
    }

    const { translated } = await translateAcademy({ organizationId, runId, work });

    if (!translated) {
      throw new Error("Nothing was translated.");
    }

    const save = () => saveTranslatedAcademy({ language: "pt", organizationId, translated });
    await save();
    await save();

    await expect(listCourses({ language: "pt", organizationId })).resolves.toMatchObject([
      {
        lessons: ["PT Start: Get paid on time", "PT Finish: Get paid on time"],
        line: "PT Get paid on time, given away.",
        title: "PT Get paid on time",
      },
      { title: "PT Number your invoices" },
    ]);

    await expect(translateAcademy({ organizationId, runId, work })).resolves.toMatchObject({
      translated: null,
    });
  });

  it("owes a language switched on again what the page got without it", async () => {
    const { organizationId, owe, owner, product } = await company({ languages: ["en", "pt"] });

    await db.insert(tables.brandPages).values({ example: "", language: "pt", organizationId });

    const listOwed = async () => {
      const writes = await db.query.academyWrites.findMany({
        orderBy: { language: "asc" },
        where: { productId: product.id },
      });

      return writes.map(({ language }) => language);
    };

    await signInAs(owner);
    await setBrandLanguage({ language: "pt", on: false, organizationId });
    await owe();

    await expect(listOwed()).resolves.toStrictEqual(["en"]);

    await setBrandLanguage({ language: "pt", on: true, organizationId });

    await expect(listOwed()).resolves.toStrictEqual(["en", "pt"]);
  });

  it("never translates a course into the language the company wrote it in", async () => {
    const { organizationId, product } = await company({ languages: ["en", "pt"] });

    const shelf = foundRow(
      await db.insert(tables.academyShelves).values({ organizationId, position: 0 }).returning(),
    );

    const original = foundRow(
      await db
        .insert(tables.courses)
        .values({
          language: "pt",
          normalizedTitle: "receba em dia",
          organizationId,
          slug: "receba-em-dia",
          title: "Receba em dia",
        })
        .returning(),
    );

    await db
      .insert(tables.academyCourses)
      .values({
        courseId: original.id,
        kind: "idea",
        language: "pt",
        line: "Cobre antes do prazo.",
        plan: [],
        position: 0,
        productId: product.id,
        shelfId: shelf.id,
      });

    const work = { language: "pt", productIds: [product.id] };

    await expect(
      translateAcademy({ organizationId, runId: randomUUID(), work }),
    ).resolves.toMatchObject({ translated: null });
  });

  it("puts no course in zoonk.com's catalog, and never makes one the product's own", async () => {
    const { brandSlug, organizationId, owe, product } = await company();
    mockWriter([course({ product: product.name, title: "Get paid on time" })]);
    await owe();
    await write(organizationId);
    const written = await listCourses({ organizationId });

    await expect(getBrandProfile({ brandSlug, language: "en" })).resolves.toMatchObject({
      courses: [],
    });

    await expect(
      db.$count(tables.courses, matching.courses({ id: written[0]?.id ?? "", isPublished: true })),
    ).resolves.toBe(0);

    const main = await findOrCreateProductCourse({
      language: "en",
      pinnedReleaseId: null,
      productId: product.id,
      provenance: PROVENANCE,
    });

    expect(main.created).toBe(true);
    expect(main.course.id).not.toBe(written[0]?.id);
  });
});
