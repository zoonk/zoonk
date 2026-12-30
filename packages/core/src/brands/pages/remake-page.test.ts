import { randomUUID } from "node:crypto";
import { judgeBrandSite } from "@zoonk/ai/tasks/brands/brand-site-kind";
import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyAcademy } from "../../_test-utils/company-academy";
import { getAcademy } from "../academy/get-academy";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { listCompanyProducts } from "../products/list-company-products";
import { readBrandSite } from "./read-brand-site";
import { findProductsAgain, readSiteAgain, swapProducts } from "./remake-page";

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", () => ({ judgeBrandSite: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/find-on-brand-site", () => ({ findOnBrandSite: vi.fn() }));
vi.mock("./read-brand-site", () => ({ readBrandSite: vi.fn() }));

const PAGES = "Papertrail\nPapertrail sends your invoices and reminds your customers.";

function mockSite(domain: string, kind = "business") {
  vi.mocked(judgeBrandSite).mockResolvedValue({ kind, language: "en" } as Awaited<
    ReturnType<typeof judgeBrandSite>
  >);

  vi.mocked(readBrandSite).mockResolvedValue({
    site: {
      domain,
      linked: [],
      links: null,
      pages: PAGES,
      siteName: "Papertrail",
      url: `https://${domain}/`,
    },
    status: "read",
  });

  vi.mocked(findOnBrandSite).mockResolvedValue(
    taskResult({
      company: "Papertrail",
      customersGet: "Invoices that get paid.",
      products: [
        {
          customersKnow: "They bill by hand.",
          lines: { en: "Sends invoices and reminds customers." },
          name: "Papertrail",
          quote: "Papertrail sends your invoices and reminds your customers.",
        },
      ],
    }),
  );
}

/** A page whose products are the features an older reading took for products, and one of its own. */
async function oldPage() {
  const { organization, owner, product } = await brandSiteFixture();
  const organizationId = organization.id;

  const website = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ isMain: true, organizationId, origin: "site", state: "ready", title: "Site" })
      .returning(),
  );

  await db
    .update(tables.products)
    .set({ websiteDocumentId: website.id })
    .where(eq(tables.products.id, product.id));

  const [own, academy] = await Promise.all([
    productFixture({ name: "Papertrail Classes", organizationId }),
    companyAcademy({ organizationId, productId: product.id }),
  ]);

  const { hidden, last, other } = academy.courses;

  await db
    .update(tables.courses)
    .set({ model: "test" })
    .where(matching.courses({ id: { in: [hidden.id, last.id, other.id] } }));

  const run = { organizationId, runId: randomUUID() };

  const look = async () => {
    const [products, { courses }] = await Promise.all([
      listCompanyProducts({ language: "en", organizationId }),
      db.query.organizations
        .findFirst({
          columns: {},
          where: { id: organizationId },
          with: { courses: { orderBy: { title: "asc" }, where: { academyCourse: true } } },
        })
        .then(foundRow),
    ]);

    return {
      courses: courses.map(({ title }) => title),
      products: products.map(({ name }) => name),
    };
  };

  const topicId = academy.topics.first.id;
  return { domain: organization.domain ?? "", look, organizationId, own, owner, run, topicId };
}

type Run = { organizationId: string; runId: string };

async function findAgain(run: Run) {
  const site = await readSiteAgain(run);
  const found = site && (await findProductsAgain({ ...run, site }));

  if (!found) {
    throw new Error("Nothing was found");
  }

  return found;
}

/** Signs in someone at the company, about to change the product its website named. */
async function editAs({
  organizationId,
  owner,
}: Pick<Awaited<ReturnType<typeof oldPage>>, "organizationId" | "owner">) {
  await signInAs(owner);
  const where = { name: "Papertrail", organizationId };
  return foundRow(await db.query.products.findFirst({ where })).id;
}

describe("making a page again", () => {
  it("puts what's sold in the place of features, and keeps what the company made or hid", async () => {
    const { domain, look, organizationId, own, run } = await oldPage();
    mockSite(domain);

    const found = await findAgain(run);

    await swapProducts({ ...run, found, language: "en" });
    // The step can run again after its write committed.
    await swapProducts({ ...run, found, language: "en" });

    await expect(look()).resolves.toStrictEqual({
      courses: ["Ask for a deposit", "Raise your price"],
      products: ["Papertrail", own.name],
    });

    const owed = await db.query.academyWrites.findMany({
      orderBy: { product: { name: "asc" } },
      where: { product: { organizationId } },
      with: { product: true },
    });

    expect(owed.map(({ product, status }) => [product.name, status])).toStrictEqual([
      ["Papertrail", "pending"],
      [own.name, "pending"],
    ]);

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }).then(foundRow),
    ).resolves.toMatchObject({ state: "ready" });
  });

  it("brings back a product the website names again, unless the company took it off", async () => {
    const { domain, look, own, owner, run, organizationId } = await oldPage();
    mockSite(domain);

    const found = await findAgain(run);
    const [product] = found.products;
    const missed = { ...found, products: [{ ...product!, name: "Reminders" }] };

    await swapProducts({ ...run, found, language: "en" });
    await swapProducts({ ...run, found: missed, language: "en" });

    await expect(look()).resolves.toMatchObject({ products: ["Reminders", own.name] });

    await swapProducts({ ...run, found, language: "en" });

    await expect(look()).resolves.toMatchObject({ products: ["Papertrail", own.name] });

    const id = await editAs({ organizationId, owner });

    await publishBrandChanges({
      input: { fixes: [{ changes: [{ archive: true, id, model: "Product" }] }] },
      organizationId,
    });

    await swapProducts({ ...run, found, language: "en" });

    await expect(look()).resolves.toMatchObject({ products: [own.name] });
  });

  it("keeps what the company added by hand or renamed, which its website calls something else", async () => {
    const { domain, look, own, owner, run, organizationId } = await oldPage();
    mockSite(domain);
    const found = await findAgain(run);
    await swapProducts({ ...run, found, language: "en" });

    const id = await editAs({ organizationId, owner });

    await publishBrandChanges({
      input: {
        fixes: [
          { changes: [{ id, model: "Product", set: { name: "Papertrail Billing" } }] },
          {
            changes: [
              {
                create: { name: "Receipts", words: { en: { line: "A photo is enough." } } },
                model: "Product",
              },
            ],
          },
        ],
      },
      organizationId,
    });

    await swapProducts({ ...run, found, language: "en" });

    const { products } = await look();

    expect(products.toSorted()).toStrictEqual(
      ["Papertrail Billing", "Receipts", own.name].toSorted(),
    );
  });

  it("keeps a topic the company named, with its courses", async () => {
    const { domain, look, organizationId, owner, run, topicId } = await oldPage();
    mockSite(domain);

    await signInAs(owner);

    await expect(
      publishBrandChanges({
        input: {
          fixes: [{ changes: [{ id: topicId, model: "BrandTopic", set: { en: "Our people" } }] }],
        },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await swapProducts({ ...run, found: await findAgain(run), language: "en" });

    await expect(look()).resolves.toMatchObject({
      courses: ["Ask for a deposit", "Raise your price", "Say no kindly"],
    });
  });

  it("changes nothing when the website can't be read", async () => {
    const { look, organizationId, run } = await oldPage();
    const before = await look();

    vi.mocked(readBrandSite).mockResolvedValue({
      domain: null,
      reason: "timeout",
      status: "unreachable",
    });

    await expect(readSiteAgain(run)).resolves.toBeNull();
    await expect(look()).resolves.toStrictEqual(before);

    const { courses } = await getAcademy({ language: "en", organizationId });

    expect(courses).not.toHaveLength(0);
  });

  it("makes nothing of a website that became one we don't make pages for", async () => {
    const { domain, run } = await oldPage();
    mockSite(domain, "restricted");

    await expect(readSiteAgain(run)).resolves.toBeNull();
  });

  it("leaves a page alone that was taken down while its website was read", async () => {
    const { domain, look, organizationId, run } = await oldPage();
    const before = await look();
    mockSite(domain);
    const found = await findAgain(run);

    await db
      .update(tables.brandSites)
      .set({ removedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(swapProducts({ ...run, found, language: "en" })).resolves.toBe(false);
    await expect(look()).resolves.toStrictEqual(before);
  });
});
