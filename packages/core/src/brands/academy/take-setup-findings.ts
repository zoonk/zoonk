import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { toNameKey } from "../../library/products/product-keys";
import { publishForOwner } from "../changes/publish-brand-changes";
import { readFindings } from "../websites/findings";
import { listOwnWebsites } from "../websites/own-websites";
import { listTakenNames } from "../websites/taken-names";

/** What one website sells that the page doesn't have, taken whole: another may have brought some. */
async function takeWebsite(id: string, organizationId: string): Promise<void> {
  const [document, taken] = await Promise.all([
    db.query.brandDocuments.findFirst({ columns: { findings: true }, where: { id } }),
    listTakenNames(organizationId),
  ]);

  const findings = readFindings(document?.findings);

  if (!findings) {
    return;
  }

  const products = findings.products.flatMap(({ key, name }) =>
    taken.has(toNameKey(name)) ? [] : key,
  );

  const change = {
    id,
    model: "BrandDocument",
    takeFindings: { products, revision: findings.revision },
  };

  const { status } = await publishForOwner({
    input: { fixes: [{ changes: [change] }] },
    organizationId,
  });

  // The academy is written from the rest, and this one's products still wait in Sources.
  if (status !== "published") {
    reportFailure("Adding what a company's website sells failed", { tags: { status } });
  }
}

/**
 * Internal workflow bridge. Before a company's first courses are written, what all its websites sell
 * joins its page, as its team saw while gathering them. What's found later waits for the team to pick.
 */
export async function takeSetupFindings(organizationId: string): Promise<void> {
  const [site, written] = await Promise.all([
    db.query.brandSites.findFirst({
      where: { organizationId, removedAt: { isNull: true }, state: "draft" },
    }),
    db.$count(
      tables.academyWrites,
      matching.academyWrites({ product: { organizationId }, status: "completed" }),
    ),
  ]);

  if (!site || written > 0) {
    return;
  }

  const { websites } = await listOwnWebsites(organizationId);

  for (const { id } of websites) {
    // oxlint-disable-next-line no-await-in-loop -- Two websites can sell one product, which the first one adds.
    await takeWebsite(id, organizationId);
  }
}
