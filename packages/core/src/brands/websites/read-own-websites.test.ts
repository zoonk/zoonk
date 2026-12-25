import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { sourceKey } from "../pages/generation";
import { readOwnWebsites } from "./read-own-websites";

type Site = { isMain?: boolean; pages?: string[]; products?: string[]; url: string };

async function connect(organizationId: string, { isMain, pages = [], products = [], url }: Site) {
  const website = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ isMain, organizationId, origin: "site", state: "ready", title: url, url })
      .returning(),
  );

  const sources = await Promise.all(pages.map((extractedText) => sourceFixture({ extractedText })));

  if (sources.length > 0) {
    await db
      .insert(tables.brandDocumentSources)
      .values(sources.map((source) => ({ documentId: website.id, sourceId: source.id })));
  }

  const taken = await Promise.all(
    products.map((name) => productFixture({ name, organizationId, websiteDocumentId: website.id })),
  );

  return { taken, website };
}

describe(readOwnWebsites, () => {
  it("reads the first website from what its page was made from until its own pages are read", async () => {
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;
    const url = `https://${organization.domain}`;

    await sourceFixture({
      extractedText: "We send invoices.",
      identityKey: sourceKey(organizationId),
    });

    const { website } = await connect(organizationId, { isMain: true, url });

    await expect(readOwnWebsites(organizationId)).resolves.toMatchObject([
      { isMain: true, pages: [{ text: "We send invoices." }] },
    ]);

    const read = await sourceFixture({ extractedText: "We send invoices and reminders." });

    await db
      .insert(tables.brandDocumentSources)
      .values({ documentId: website.id, sourceId: read.id });

    await expect(readOwnWebsites(organizationId)).resolves.toMatchObject([
      { isMain: true, pages: [{ text: "We send invoices and reminders." }] },
    ]);
  });

  it("gives each website its own products, and none the company took out", async () => {
    const { organization } = await brandSiteFixture();
    const organizationId = organization.id;

    const { taken } = await connect(organizationId, {
      pages: ["Our cards."],
      products: ["Harbor Cards", "Harbor Reports"],
      url: `https://shop.${organization.domain}`,
    });

    await db
      .update(tables.products)
      .set({ archivedAt: new Date() })
      .where(eq(tables.products.id, taken[1]?.id ?? ""));

    const [website] = await readOwnWebsites(organizationId);

    expect(website?.products.map(({ name }) => name)).toStrictEqual(["Harbor Cards"]);
  });

  it("never reads a website the company didn't show is its own", async () => {
    const { organization } = await brandSiteFixture();

    await connect(organization.id, {
      pages: ["Another company's words."],
      url: `https://not-${organization.domain}`,
    });

    await expect(readOwnWebsites(organization.id)).resolves.toStrictEqual([]);
  });
});
