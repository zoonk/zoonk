import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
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
    const was = { about: null, line: "Sends an invoice in a minute." };

    await expect(read()).resolves.toMatchObject({ product: { words: was } });

    // Both opened the page before either published.
    const publish = (words: { about: string | null; line: string }) =>
      publishEdits({
        edits: [{ id: product.id, model: "ProductWord", set: { en: words }, was: { en: was } }],
        organizationId,
      });

    const theirs = { about: "It sends your invoices.", line: "Get paid sooner." };
    const published = await publish(theirs);

    await expect(publish({ about: null, line: "Chase late bills." })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(read()).resolves.toMatchObject({ product: { words: theirs } });
    await expect(undo(published, organizationId)).resolves.toMatchObject({ status: "published" });
    await expect(read()).resolves.toMatchObject({ product: { words: was } });
  });

  it("keeps the part of a use someone leaves out, and puts a removed one back whole", async () => {
    const { academy, organizationId, owner, product } = await companyWorld();
    await signInAs(owner);
    const { id } = academy.uses.first;

    const readFirst = async () => {
      const answer = await getTeamProduct({ organizationId, productId: product.id });
      return answer.status === "ready" ? answer.uses[0] : answer;
    };

    const publish = (edit: object) =>
      publishEdits({ edits: [{ id, model: "ProductUse", ...edit }], organizationId });

    const words = { line: "It writes to them for you.", title: "Chase late payers" };
    await publish({ set: { en: words }, was: { en: { line: null, title: words.title } } });

    await publish({ set: { en: { title: "Get paid on time" } }, was: { en: words } });
    const said = { ...words, title: "Get paid on time" };

    const use = { id, topicId: academy.topics.first.id, words: said };

    await expect(readFirst()).resolves.toMatchObject(use);

    const removed = await publish({ remove: true, was: { en: said } });

    await expect(readFirst()).resolves.toMatchObject({ id: academy.uses.second.id });

    await undo(removed, organizationId);

    await expect(readFirst()).resolves.toMatchObject(use);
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

  it("adds a use once however often one press of Add arrives", async () => {
    const { organizationId, owner, product } = await companyWorld();
    await signInAs(owner);
    const title = "Prepare a cash flow report";

    const words = { en: { line: null, title } };
    const change = { create: { productId: product.id, words }, model: "ProductUse" };
    const input = { fixes: [{ changes: [change] }], requestKey: randomUUID() };
    const press = () => publishBrandChanges({ input, organizationId });

    await Promise.all([press(), press()]);

    await expect(press()).resolves.toMatchObject({ status: "published" });

    const page = await getTeamProduct({ organizationId, productId: product.id });

    expect(
      page.status === "ready" && page.uses.filter((use) => use.words?.title === title),
    ).toHaveLength(1);
  });
});
