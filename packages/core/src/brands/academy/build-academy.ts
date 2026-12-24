import "server-only";
import { type BrandSite, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toNameKey } from "../../library/products/product-keys";
import { getBrandActor } from "../_utils/brand-actor";
import { sitePageTags } from "../sites/get-site";
import { lockTeam } from "../team/lock-team";
import { askForAcademy, oweAcademy } from "./owe-academy";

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
 * The run waits for what's still being read, so nobody has to before they press.
 * Once, however often it's pressed: a later press writes only what couldn't be, or its first lesson.
 */
export async function buildAcademy({ organizationId: company }: { organizationId?: string } = {}) {
  const actor = await getBrandActor({ organizationId: company, role: "admin" });

  if (actor.status !== "ready") {
    return { status: "refused" as const };
  }

  const { organizationId, userId } = actor;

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
    const productIds = products.map(({ id }) => id);

    if (!(await oweAcademy(tx, { organizationId, productIds, userId }))) {
      await askForAcademy(tx, { organizationId, userId });
    }

    return "building" as const;
  });

  revalidateCourseContent(sitePageTags(organizationId));
  return { status };
}
