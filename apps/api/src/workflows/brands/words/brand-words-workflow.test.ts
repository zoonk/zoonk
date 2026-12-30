import { randomUUID } from "node:crypto";
import { getCurrentHold } from "@zoonk/ai/provenance/hold";
import { drawBrandCoursePicture } from "@zoonk/ai/tasks/brands/brand-course-picture";
import { describeCoursePictures } from "@zoonk/ai/tasks/brands/describe-course-pictures";
import { describeProduct } from "@zoonk/ai/tasks/brands/describe-product";
import { organizeAcademy } from "@zoonk/ai/tasks/brands/organize-academy";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { taskResult } from "@zoonk/testing/task-result";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_IMAGE } from "../../images/_test-utils/image-results";
import { brandWordsWorkflow } from "./brand-words-workflow";

vi.mock("@zoonk/core/images/upload-image", async (original) => ({
  ...(await original<object>()),
  uploadImage: vi.fn(async ({ fileName }: { fileName: string }) => ({
    data: `https://example.com/${fileName}`,
    error: null,
  })),
}));

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/brand-course-picture", () => ({ drawBrandCoursePicture: vi.fn() }));

vi.mock("@zoonk/ai/tasks/brands/describe-course-pictures", () => ({
  describeCoursePictures: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/describe-product", () => ({ describeProduct: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/organize-academy", () => ({ organizeAcademy: vi.fn() }));

/** A page from before topics: one course, one product, no picture, and nothing written about either. */
async function oldPage() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;
  const source = await sourceFixture({ extractedText: "Sends an invoice.", visibility: "public" });
  const owedAt = new Date();

  await db
    .update(tables.organizations)
    .set({ domain: `papertrail-${randomUUID()}.com`, topicsOwedAt: owedAt, website: null })
    .where(eq(tables.organizations.id, organizationId));

  await db
    .update(tables.products)
    .set({ websiteSourceId: source.id, wordsOwedAt: owedAt })
    .where(eq(tables.products.id, product.id));

  const course = await courseFixture({ isPublished: false, organizationId });

  await db
    .insert(tables.academyCourses)
    .values({
      courseId: course.id,
      kind: "idea",
      language: "en",
      line: "Ask before you start.",
      plan: [],
      position: 0,
      productId: product.id,
    });

  return organizationId;
}

const readPage = (id: string) =>
  db.query.organizations
    .findFirst({
      where: { id },
      with: {
        brandTopics: { with: { words: true } },
        courses: { columns: { imageUrl: true }, where: { academyCourse: true } },
        products: { with: { uses: { with: { words: true } }, words: true } },
      },
    })
    .then(foundRow);

describe(brandWordsWorkflow, () => {
  beforeEach(() => {
    vi.mocked(drawBrandCoursePicture)
      .mockReset()
      .mockResolvedValue({
        ...taskResult({ image: { base64: "", mediaType: "image/png", uint8Array: TEST_IMAGE } }),
        prompt: "",
      });

    vi.mocked(fetch).mockImplementation(async () => new PageResponse("", { status: 404 }));

    vi.mocked(organizeAcademy).mockResolvedValue(
      taskResult({ topics: [{ courses: [0], existing: null, names: { en: "Getting paid" } }] }),
    );

    vi.mocked(describeCoursePictures).mockResolvedValue(
      taskResult({ pictures: ["a dented bell"] }),
    );

    vi.mocked(describeProduct).mockImplementation(async ({ topics }) =>
      taskResult({
        uses: [
          {
            quote: "Sends an invoice",
            topic: topics.length > 0 ? 0 : null,
            words: { en: { line: "It writes it for you.", title: "Send an invoice" } },
          },
        ],
        words: { en: { about: "It works on a phone.", line: "An app for invoices." } },
      }),
    );
  });

  it("gives an old page what it lacks once: topics, products on them, pictures", async () => {
    const organizationId = await oldPage();
    await brandWordsWorkflow(organizationId);
    await brandWordsWorkflow(organizationId);

    const { brandTopics, courses, links, products, topicsOwedAt } = await readPage(organizationId);

    expect(brandTopics).toMatchObject([{ words: [{ name: "Getting paid" }] }]);

    expect(products).toMatchObject([
      {
        uses: [{ topicId: brandTopics[0]?.id, words: [{ title: "Send an invoice" }] }],
        words: [{ about: "It works on a phone." }],
        wordsOwedAt: null,
      },
    ]);

    expect(topicsOwedAt).toBeNull();
    expect(courses).toStrictEqual([{ imageUrl: expect.stringContaining("companies/courses/") }]);
    expect(drawBrandCoursePicture).toHaveBeenCalledOnce();
    // Its website doesn't answer, so nobody asks it again each day.
    expect(links).toStrictEqual([]);
    expect(organizeAcademy).toHaveBeenCalledOnce();
    expect(describeProduct).toHaveBeenCalledOnce();
  });

  it("leaves a product for the run that puts its courses on topics", async () => {
    const reports = recordFailureReports();
    const organizationId = await oldPage();
    vi.mocked(organizeAcademy).mockRejectedValueOnce(new Error("busy"));
    await brandWordsWorkflow(organizationId);

    await expect(readPage(organizationId)).resolves.toMatchObject({
      brandTopics: [],
      products: [{ uses: [], wordsOwedAt: expect.any(Date) }],
      topicAttempts: 1,
      topicsOwedAt: expect.any(Date),
    });

    expect(JSON.stringify(reports)).toContain("brandTopics");

    await brandWordsWorkflow(organizationId);
    const { brandTopics, products } = await readPage(organizationId);

    expect(brandTopics).toHaveLength(1);

    expect(products).toMatchObject([
      { uses: [{ topicId: brandTopics[0]?.id }], wordsOwedAt: null },
    ]);
  });

  it("puts what it writes and draws on a paying company's bill, and on Zoonk's for the rest", async () => {
    const [paying, free] = await Promise.all([oldPage(), oldPage()]);
    const now = Date.now();
    const payers: (string | undefined)[] = [];

    await subscriptionFixture({
      periodEnd: new Date(now + 20 * MS_PER_DAY),
      periodStart: new Date(now - 10 * MS_PER_DAY),
      plan: "company",
      referenceId: paying,
      stripeSubscriptionId: `sub_${paying}`,
    });

    vi.mocked(describeProduct).mockImplementation(async () => {
      payers.push(getCurrentHold());

      return taskResult({
        uses: [],
        words: { en: { about: "It works on a phone.", line: "An app for invoices." } },
      });
    });

    vi.mocked(describeCoursePictures).mockImplementation(async () => {
      payers.push(getCurrentHold());
      return taskResult({ pictures: ["a dented bell"] });
    });

    await brandWordsWorkflow(paying);
    const hold = await db.query.brandHolds.findFirst({ where: { organizationId: paying } });

    expect(hold?.settledAt).toStrictEqual(expect.any(Date));
    expect(payers.splice(0)).toStrictEqual([hold?.id, hold?.id]);


    await brandWordsWorkflow(free);

    expect(payers).toStrictEqual([undefined, undefined]);
  });
});
