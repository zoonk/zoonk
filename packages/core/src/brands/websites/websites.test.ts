import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { companyWorld, subscribe } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { giveBrandPage } from "../pages/give-page";
import { takeBackDomain } from "./drop-proofs";
import { type FoundProduct } from "./findings";

async function found(name: string, website: string): Promise<FoundProduct> {
  const source = await sourceFixture();

  return {
    customersKnow: null,
    key: name,
    lines: { en: `${name} in one line.` },
    name,
    sourceId: source.id,
    website,
  };
}

/** A company that doesn't pay, whose second website was just read. */
async function connected({
  products = ["Tidewater Cards", "Tidewater Reports"],
  provedDomain = null,
}: { products?: string[]; provedDomain?: string | null } = {}) {
  const { organization } = await brandSiteFixture();
  const organizationId = organization.id;
  const host = provedDomain ?? `shop.${organization.domain ?? ""}`;
  const url = `https://${host}`;
  const revision = randomUUID();

  const website = await prisma.brandDocument.create({
    data: {
      findings: { products: await Promise.all(products.map((name) => found(name, url))), revision },
      organizationId,
      origin: "site",
      ...(provedDomain && { proof: "email", provedAt: new Date(), provedDomain }),
      state: "ready",
      title: host,
      url,
    },
  });

  const { user } = await brandMemberFixture({ organizationId, role: "admin" });
  await signInAs(user);
  return { organizationId, revision, website };
}

type Connected = Awaited<ReturnType<typeof connected>>;

function take({ organizationId, revision, website }: Connected, products: string[]) {
  return publishBrandChanges({
    input: {
      fixes: [
        {
          changes: [
            { id: website.id, model: "BrandDocument", takeFindings: { products, revision } },
          ],
        },
      ],
    },
    organizationId,
  });
}

function listFrom(websiteDocumentId: string) {
  return prisma.product
    .findMany({ orderBy: { name: "asc" }, where: { archivedAt: null, websiteDocumentId } })
    .then((products) => products.map((product) => product.name));
}

async function readPage(organizationId: string) {
  const page = await prisma.brandPage.findFirstOrThrow({
    where: { language: "en", organizationId },
  });

  return page.productLines as { line: string; productId: string }[];
}

describe("taking what a website brings", () => {
  it("adds only what was picked, second on the page, before the company pays for anything", async () => {
    const world = await connected();
    const [lead] = await readPage(world.organizationId);

    await expect(take(world, ["Tidewater Cards"])).resolves.toMatchObject({ status: "published" });
    await expect(listFrom(world.website.id)).resolves.toStrictEqual(["Tidewater Cards"]);

    const lines = await readPage(world.organizationId);

    expect(lines[0]).toStrictEqual(lead);
    expect(lines[lead ? 1 : 0]?.line).toBe("Tidewater Cards in one line.");
  });

  it("puts everything back with one undo, and takes it again as the same product", async () => {
    const world = await connected();
    const before = await readPage(world.organizationId);
    const taken = await take(world, ["Tidewater Cards"]);
    const batchId = taken.status === "published" ? taken.batchId : "";

    const [product] = await prisma.product.findMany({
      where: { websiteDocumentId: world.website.id },
    });

    await expect(
      undoBrandChanges({ input: { batchId }, organizationId: world.organizationId }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);

    const website = await prisma.brandDocument.findUniqueOrThrow({
      where: { id: world.website.id },
    });

    expect(website.findings).toStrictEqual(world.website.findings);

    await take(world, ["Tidewater Cards"]);

    await expect(
      prisma.product.findUnique({ where: { id: product?.id ?? "" } }),
    ).resolves.toMatchObject({ archivedAt: null });

    const after = await readPage(world.organizationId);

    expect(after).toHaveLength(before.length + 1);
  });

  it("refuses a choice made on an older reading", async () => {
    const world = await connected();

    await expect(
      take({ ...world, revision: randomUUID() }, ["Tidewater Cards"]),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
  });

  it("refuses another company's products until the website is shown to be its own", async () => {
    const world = await connected();

    await prisma.brandDocument.update({
      data: { url: "https://velocino.example" },
      where: { id: world.website.id },
    });

    await expect(take(world, ["Tidewater Cards"])).resolves.toMatchObject({ status: "invalid" });
  });
});

describe("without a plan", () => {
  it("still refuses an edit of a lesson, alone or sent with a website's", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    await prisma.subscription.deleteMany({ where: { referenceId: organizationId } });
    const { user } = await brandMemberFixture({ organizationId, role: "admin" });
    await signInAs(user);

    const lesson = { id: world.lessonId, model: "Lesson", set: { title: "Send it today" } };
    const website = { archive: true, id: world.document.id, model: "BrandDocument" };

    const publish = (...changes: object[]) =>
      publishBrandChanges({
        input: { fixes: changes.map((change) => ({ changes: [change] })) },
        organizationId,
      });

    await expect(publish(lesson)).resolves.toStrictEqual({ status: "subscriptionNeeded" });
    await expect(publish(website, lesson)).resolves.toStrictEqual({ status: "subscriptionNeeded" });

    await expect(prisma.contentFix.count({ where: { organizationId } })).resolves.toBe(0);
    await expect(publish(website)).resolves.toMatchObject({ status: "published" });
  });
});

describe("taking a website out", () => {
  it("takes its products along, and one undo brings both back", async () => {
    const world = await connected();
    await take(world, ["Tidewater Cards", "Tidewater Reports"]);

    const removed = await publishBrandChanges({
      input: {
        fixes: [{ changes: [{ archive: true, id: world.website.id, model: "BrandDocument" }] }],
      },
      organizationId: world.organizationId,
    });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);

    await undoBrandChanges({
      input: { batchId: removed.status === "published" ? removed.batchId : "" },
      organizationId: world.organizationId,
    });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([
      "Tidewater Cards",
      "Tidewater Reports",
    ]);
  });
});

describe("a domain or a page that changes hands", () => {
  it("takes back what someone with a mailbox there brought to another company", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    await take(world, ["Tidewater Cards"]);
    const owner = await brandSiteFixture();

    await prisma.$transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
    await expect(take(world, ["Tidewater Reports"])).resolves.toMatchObject({ status: "invalid" });
  });

  it("takes back a product its company moved elsewhere on that domain", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    const { organizationId, website } = world;

    await prisma.brandDocument.update({
      data: { url: `https://${domain}/shop` },
      where: { id: website.id },
    });

    await take(world, ["Tidewater Cards"]);
    await subscribe(organizationId);

    const product = await prisma.product.findFirstOrThrow({
      where: { websiteDocumentId: website.id },
    });

    const set = { website: `https://${domain}/elsewhere` };

    await expect(
      publishBrandChanges({
        input: { fixes: [{ changes: [{ id: product.id, model: "Product", set }] }] },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const owner = await brandSiteFixture();

    await prisma.$transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    const after = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });

    expect(after).toMatchObject({ archivedAt: expect.any(Date), ...set });
  });

  it("brings no products back with a website that was lost while it was out", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    await take(world, ["Tidewater Cards"]);

    const removed = await publishBrandChanges({
      input: {
        fixes: [{ changes: [{ archive: true, id: world.website.id, model: "BrandDocument" }] }],
      },
      organizationId: world.organizationId,
    });

    const owner = await brandSiteFixture();

    await prisma.$transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    await expect(
      undoBrandChanges({
        input: { batchId: removed.status === "published" ? removed.batchId : "" },
        organizationId: world.organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
  });

  it("leaves the next team without the last one's other domains", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    await take(world, ["Tidewater Cards"]);
    const { organizationId } = world;

    await prisma.brandSite.update({ data: { claimedAt: new Date() }, where: { organizationId } });

    await prisma.$transaction((tx) =>
      giveBrandPage(tx, { organizationId, people: [], proof: "dns" }),
    );

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
  });
});
