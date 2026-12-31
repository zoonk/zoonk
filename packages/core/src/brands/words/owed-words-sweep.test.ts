import { randomUUID } from "node:crypto";
import { organizeAcademy } from "@zoonk/ai/tasks/brands/organize-academy";
import { type BrandSite, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture, brandTopicFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { organizeTopics, takeTopicWork } from "./organize-topics";
import { oweProductWords, oweTopics } from "./owe-words";
import { listBrandsOwedWords } from "./owed-words";

const isListed = async (id: string) => (await listBrandsOwedWords()).includes(id);

async function company(site?: Partial<BrandSite>) {
  const { organization, product } = await brandSiteFixture({ site });
  const organizationId = organization.id;
  const productId = product.id;

  await db.transaction(async (tx) => {
    await oweTopics(tx, organizationId);
    await oweProductWords(tx, { id: productId });
  });

  return { organizationId, productId };
}

async function settleLinksAndProduct({
  organizationId,
  productId,
}: Awaited<ReturnType<typeof company>>) {
  await db
    .update(tables.organizations)
    .set({ links: [] })
    .where(eq(tables.organizations.id, organizationId));

  await db
    .update(tables.products)
    .set({ wordsOwedAt: null })
    .where(eq(tables.products.id, productId));
}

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

describe(listBrandsOwedWords, () => {
  // A sweep takes a few brands a day, so what other files left owed would crowd these out.
  beforeEach(async () => {
    await db.update(tables.organizations).set({ links: [], topicsOwedAt: null });
    await db.update(tables.products).set({ wordsOwedAt: null });
    await db.update(tables.academyCourses).set({ hiddenAt: new Date() });
  });

  it("lists a page people can open, claimed or not, until nothing's owed", async () => {
    const [claimed, unclaimed] = [await company(), await zoonkBrand()];
    const hidden = await company({ claimedAt: null });
    const down = await company({ removedAt: new Date() });

    await expect(isListed(claimed.organizationId)).resolves.toBe(true);
    await expect(isListed(unclaimed)).resolves.toBe(true);
    await expect(isListed(hidden.organizationId)).resolves.toBe(false);
    await expect(isListed(down.organizationId)).resolves.toBe(false);

    await settleLinksAndProduct(claimed);

    await expect(isListed(claimed.organizationId)).resolves.toBe(false);
  });

  it("lists a page whose topics lack a name in a language it's in, and no page that lacks none", async () => {
    const { organizationId, productId } = await company({ languages: ["en", "pt"] });
    const topic = await brandTopicFixture({ organizationId, words: { en: "Getting paid" } });

    const course = await courseFixture({
      brandTopicId: topic.id,
      imageUrl: "https://example.org/cover.png",
      isPublished: false,
      organizationId,
    });

    await db
      .insert(tables.academyCourses)
      .values({
        courseId: course.id,
        kind: "idea",
        language: "en",
        line: "Collect a deposit, given away.",
        plan: [],
        position: 0,
        productId,
      });

    await settleLinksAndProduct({ organizationId, productId });

    vi.mocked(organizeAcademy).mockRejectedValueOnce(new Error("busy"));
    const owedAt = foundRow(await takeTopicWork(organizationId));

    await expect(organizeTopics({ organizationId, owedAt, runId: randomUUID() })).rejects.toThrow(
      "busy",
    );

    await expect(isListed(organizationId)).resolves.toBe(true);

    await db
      .insert(tables.brandTopicWords)
      .values({ language: "pt", name: "Receber", topicId: topic.id });

    await expect(takeTopicWork(organizationId)).resolves.toBeNull();
    await expect(isListed(organizationId)).resolves.toBe(false);
  });
});
