import "server-only";
import { type BrandSite, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toNameKey } from "../../library/products/product-keys";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { sitePageTags } from "../sites/get-site";
import { lockTeam } from "../team/lock-team";
import { readFindings } from "../websites/findings";
import { listOwnWebsites } from "../websites/own-websites";
import { oweAcademy } from "./owe-academy";

/** What the company's other websites sell joins its page, as it saw beside its sources. */
async function takeFindings({ organizationId }: BrandActor): Promise<void> {
  const { websites } = await listOwnWebsites(organizationId);

  const documents = await prisma.brandDocument.findMany({
    orderBy: { id: "asc" },
    select: { findings: true, id: true },
    where: { id: { in: websites.map(({ id }) => id) } },
  });

  for (const { findings: stored, id } of documents) {
    const findings = readFindings(stored);

    if (findings) {
      const products = findings.products.map(({ key }) => key);

      const change = {
        id,
        model: "BrandDocument",
        takeFindings: { products, revision: findings.revision },
      };
      // oxlint-disable-next-line no-await-in-loop -- Two websites can sell one product, which the first one adds.
      await publishBrandChanges({ input: { fixes: [{ changes: [change] }] }, organizationId });
    }
  }
}

/** A company we found nothing to sell for still has itself: its courses are about what it does. */
async function listProducts(tx: TransactionClient, organizationId: string) {
  const products = await tx.product.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    where: { archivedAt: null, organizationId },
  });

  if (products.length > 0) {
    return products;
  }

  const { description, domain, name, website } = await tx.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });

  const normalizedName = toNameKey(name) || organizationId;

  const own = {
    archivedAt: null,
    description: description ?? "",
    generatedAt: new Date(),
    model: "company",
    name,
    promptVersion: "company",
    runId: organizationId,
    website: website ?? `https://${domain}/`,
  };

  return [
    await tx.product.upsert({
      create: { ...own, normalizedName, organizationId, slug: organizationId },
      update: own,
      where: { organizationName: { normalizedName, organizationId } },
    }),
  ];
}

/** Opens the academy to its team, with a page for its courses to go on. */
async function openAcademy(tx: TransactionClient, site: BrandSite): Promise<void> {
  const { languages, organizationId } = site;
  const products = await listProducts(tx, organizationId);

  const { description } = await tx.organization.findUniqueOrThrow({
    where: { id: organizationId },
  });

  const key = { language: languages[0] ?? "en", organizationId };

  const productLines = products.map((product) => ({
    line: product.description,
    productId: product.id,
  }));

  await tx.brandPage.upsert({
    create: { ...key, example: "", line: description, productLines },
    update: { productLines },
    where: { organizationLanguage: key },
  });

  await tx.brandSite.update({ data: { state: "draft" }, where: { organizationId } });
}

/**
 * Has a company's academy written from everything it gave us, for its team alone until it goes live.
 * Once, however often it's pressed: a later press writes again only what couldn't be written.
 */
export async function buildAcademy({ organizationId: company }: { organizationId?: string } = {}) {
  const actor = await getBrandActor({ organizationId: company, role: "admin" });

  if (actor.status !== "ready") {
    return { status: "refused" as const };
  }

  const { organizationId, userId } = actor;
  const before = await prisma.brandSite.findUnique({ where: { organizationId } });

  if (before?.state === "found") {
    await takeFindings(actor);
  }

  const status = await prisma.$transaction(async (tx) => {
    await lockTeam(tx, organizationId);
    await lockBrandProducts(tx, organizationId);

    const site = await tx.brandSite.findUnique({
      where: {
        claimedAt: { not: null },
        organization: { members: { some: { role: { in: ["admin", "owner"] }, userId } } },
        organizationId,
        removedAt: null,
        state: { in: ["draft", "found"] },
      },
    });

    if (!site) {
      return "refused" as const;
    }

    if (site.state === "found") {
      await openAcademy(tx, site);
    }

    const products = await tx.product.findMany({ where: { archivedAt: null, organizationId } });
    await oweAcademy(tx, { organizationId, productIds: products.map(({ id }) => id), userId });
    return "building" as const;
  });

  revalidateCourseContent(sitePageTags(organizationId));
  return { status };
}
