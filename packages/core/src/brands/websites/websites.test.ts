import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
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

  const website = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        findings: {
          products: await Promise.all(products.map((name) => found(name, url))),
          revision,
        },
        organizationId,
        origin: "site",
        ...(provedDomain && { proof: "email", provedAt: new Date(), provedDomain }),
        state: "ready",
        title: host,
        url,
      })
      .returning(),
  );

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
  return db.query.products
    .findMany({
      orderBy: { name: "asc" },
      where: { archivedAt: { isNull: true }, websiteDocumentId },
    })
    .then((products) => products.map((product) => product.name));
}

async function readPage(organizationId: string) {
  const page = foundRow(
    await db.query.brandPages.findFirst({ where: { language: "en", organizationId } }),
  );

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

    const [product] = await db.query.products.findMany({
      where: { websiteDocumentId: world.website.id },
    });

    await expect(
      undoBrandChanges({ input: { batchId }, organizationId: world.organizationId }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);

    const website = foundRow(
      await db.query.brandDocuments.findFirst({ where: { id: world.website.id } }),
    );

    expect(website.findings).toStrictEqual(world.website.findings);

    await take(world, ["Tidewater Cards"]);

    await expect(
      db.query.products.findFirst({ where: { id: product?.id ?? "" } }),
    ).resolves.toMatchObject({ archivedAt: null });

    const after = await readPage(world.organizationId);

    expect(after).toHaveLength(before.length + 1);
  });

  it("keeps every line when two websites' products are added at once", async () => {
    const world = await connected({ products: ["Tidewater Cards"] });
    const revision = randomUUID();
    const url = `https://store.${world.website.title.replace(/^shop\./u, "")}`;

    const website = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          findings: { products: [await found("Tidewater Tiles", url)], revision },
          organizationId: world.organizationId,
          origin: "site",
          title: url,
          url,
        })
        .returning(),
    );

    const before = await readPage(world.organizationId);

    await Promise.all([
      take(world, ["Tidewater Cards"]),
      take({ ...world, revision, website }, ["Tidewater Tiles"]),
    ]);

    const lines = await readPage(world.organizationId);

    expect(lines).toHaveLength(before.length + 2);
  });

  it("keeps the company's own words about a product through an undo", async () => {
    const world = await connected();
    const taken = await take(world, ["Tidewater Cards"]);
    const { organizationId } = world;
    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    const page = foundRow(
      await db.query.brandPages.findFirst({ where: { language: "en", organizationId } }),
    );

    const line = "Cards our own printer makes.";
    const lines = await readPage(organizationId);

    const productLines = lines.map((entry) =>
      entry.line === "Tidewater Cards in one line." ? { ...entry, line } : entry,
    );

    await publishBrandChanges({
      input: { fixes: [{ changes: [{ id: page.id, model: "BrandPage", set: { productLines } }] }] },
      organizationId,
    });

    await undoBrandChanges({
      input: { batchId: taken.status === "published" ? taken.batchId : "" },
      organizationId,
    });

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);

    await take(world, ["Tidewater Cards"]);

    await expect(readPage(organizationId)).resolves.toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ line })]),
    );
  });

  it("never undoes a choice over what a newer reading found", async () => {
    const world = await connected();
    const left = await take(world, []);
    const newer = { products: [], revision: randomUUID() };

    await db
      .update(tables.brandDocuments)
      .set({ findings: newer })
      .where(eq(tables.brandDocuments.id, world.website.id));

    await undoBrandChanges({
      input: { batchId: left.status === "published" ? left.batchId : "" },
      organizationId: world.organizationId,
    });

    await expect(
      db.query.brandDocuments.findFirst({ where: { id: world.website.id } }),
    ).resolves.toMatchObject({ findings: newer });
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

    await db
      .update(tables.brandDocuments)
      .set({ url: "https://velocino.example" })
      .where(eq(tables.brandDocuments.id, world.website.id));

    await expect(take(world, ["Tidewater Cards"])).resolves.toMatchObject({ status: "invalid" });
  });
});

describe("without a plan", () => {
  it("still refuses an edit of a lesson, alone or sent with a website's", async () => {
    const world = await companyWorld();
    const { organizationId } = world;

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, organizationId));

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

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.organizationId, organizationId)),
    ).resolves.toBe(0);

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

    await db.transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
    await expect(take(world, ["Tidewater Reports"])).resolves.toMatchObject({ status: "invalid" });
  });

  it("takes back a product its company moved elsewhere on that domain", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    const { organizationId, website } = world;

    await db
      .update(tables.brandDocuments)
      .set({ url: `https://${domain}/shop` })
      .where(eq(tables.brandDocuments.id, website.id));

    await take(world, ["Tidewater Cards"]);
    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    const product = foundRow(
      await db.query.products.findFirst({ where: { websiteDocumentId: website.id } }),
    );

    const set = { website: `https://${domain}/elsewhere` };

    await expect(
      publishBrandChanges({
        input: { fixes: [{ changes: [{ id: product.id, model: "Product", set }] }] },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const owner = await brandSiteFixture();

    await db.transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    const after = foundRow(await db.query.products.findFirst({ where: { id: product.id } }));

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

    await db.transaction((tx) =>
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

  it("brings a product back as another website of theirs describes it, never as the lost one did", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ products: ["Tidewater Cards"], provedDomain: domain });
    const { organizationId, revision } = world;
    await take(world, ["Tidewater Cards"]);
    const owner = await brandSiteFixture();

    await db.transaction((tx) =>
      takeBackDomain(tx, { domain, organizationId: owner.organization.id }),
    );

    const own = foundRow(await db.query.organizations.findFirst({ where: { id: organizationId } }));
    const url = `https://shop.${own.domain}`;
    const again = await found("Tidewater Cards", url);

    const website = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          findings: { products: [again], revision },
          organizationId,
          origin: "site",
          state: "ready",
          title: url,
          url,
        })
        .returning(),
    );

    await expect(take({ ...world, website }, ["Tidewater Cards"])).resolves.toMatchObject({
      status: "published",
    });

    await expect(
      db.query.products.findMany({ where: { name: "Tidewater Cards", organizationId } }),
    ).resolves.toMatchObject([
      {
        archivedAt: null,
        website: url,
        websiteDocumentId: website.id,
        websiteSourceId: again.sourceId,
      },
    ]);
  });

  it("leaves the next team without the last one's other domains", async () => {
    const domain = `tidewater-${randomUUID()}.example`;
    const world = await connected({ provedDomain: domain });
    await take(world, ["Tidewater Cards"]);
    const { organizationId } = world;

    await db
      .update(tables.brandSites)
      .set({ claimedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await db.transaction((tx) => giveBrandPage(tx, { organizationId, people: [], proof: "dns" }));

    await expect(listFrom(world.website.id)).resolves.toStrictEqual([]);
  });
});
