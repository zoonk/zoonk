import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { publishEdits } from "../changes/publish-edits";
import { getTeamProduct } from "./team-products";

const undo = (published: object, organizationId: string) =>
  undoBrandChanges({
    input: { batchId: "batchId" in published ? published.batchId : randomUUID() },
    organizationId,
  });

describe("a product's page as its team edits it", () => {
  it("keeps what a colleague wrote first, and undoes only its own words", async () => {
    const { organizationId, owner, product } = await companyWorld();
    await signInAs(owner);

    const read = () => getTeamProduct({ organizationId, productId: product.id });
    const was = { line: "Sends an invoice in a minute." };

    await expect(read()).resolves.toMatchObject({ product: was });

    // Both opened the page before either published.
    const publish = (words: { line: string }) =>
      publishEdits({
        edits: [{ id: product.id, model: "ProductWord", set: { en: words }, was: { en: was } }],
        organizationId,
      });

    const theirs = { line: "Get paid sooner." };
    const published = await publish(theirs);

    await expect(publish({ line: "Chase late bills." })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(read()).resolves.toMatchObject({ product: theirs });
    await expect(undo(published, organizationId)).resolves.toMatchObject({ status: "published" });
    await expect(read()).resolves.toMatchObject({ product: was });
  });

  it("answers another company's product like one that doesn't exist", async () => {
    const [{ organizationId, owner }, { product }] = await Promise.all([
      companyWorld(),
      companyWorld(),
    ]);

    await signInAs(owner);

    await expect(getTeamProduct({ organizationId, productId: product.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });
});
