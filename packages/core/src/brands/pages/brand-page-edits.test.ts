import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { productFixture } from "@zoonk/testing/fixtures/products";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { changeBrandLogo } from "./change-brand-logo";
import { getBrandPage } from "./get-brand-page";
import { publishBrandPage } from "./publish-brand-page";

vi.mock(import("../../images/upload-image"), () => ({
  uploadImage: ({ fileName }: { fileName: string }) =>
    Promise.resolve({ data: `https://pictures.example/${fileName}`, error: null }),
}));

function square(edge: number) {
  return sharp({ create: { background: "#0f766e", channels: 3, height: edge, width: edge } })
    .png()
    .toBuffer();
}

async function memberOf(organizationId: string) {
  const { user } = await brandMemberFixture({ organizationId, role: "member" });
  await signInAs(user);
}

describe("a company's page as its team edits it", () => {
  it("publishes new words at once, and undoes them", async () => {
    const { organizationId } = await companyWorld();
    await memberOf(organizationId);

    const published = await publishBrandPage({
      edit: { language: "en", set: { line: "Get paid on time." }, was: { line: null } },
      organizationId,
    });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      page: { line: "Get paid on time." },
    });

    await expect(
      undoBrandChanges({
        input: { batchId: "batchId" in published ? published.batchId : randomUUID() },
        organizationId,
      }),
    ).resolves.toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      page: { line: null },
    });
  });

  it("keeps the name and the logo to admins, before any plan", async () => {
    const { organizationId, owner } = await companyWorld();
    const image = await square(200);
    await memberOf(organizationId);

    await expect(
      publishBrandPage({
        edit: { language: "en", set: { name: "Mine now" }, was: { name: "Papertrail Ledger" } },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "forbidden" });

    await expect(changeBrandLogo({ image, organizationId })).resolves.toStrictEqual({
      status: "forbidden",
    });

    await signInAs(owner);

    await expect(changeBrandLogo({ image, organizationId })).resolves.toStrictEqual({
      status: "saved",
    });

    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({
      company: { logo: `https://pictures.example/brands/${organizationId}/logo.webp` },
    });

    await db
      .delete(tables.subscriptions)
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await expect(changeBrandLogo({ image: null, organizationId })).resolves.toStrictEqual({
      status: "saved",
    });
  });

  it("keeps what someone else wrote meanwhile, and publishes the rest", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    // Both opened the form before either published.
    const was = { color: "#2f6f4f", example: "get paid by my customers on time", line: null };

    const publish = (set: { color?: string; example?: string; line?: string }) =>
      publishBrandPage({ edit: { language: "en", set, was }, organizationId });

    await expect(publish({ line: "Get paid on time." })).resolves.toMatchObject({
      status: "published",
    });

    await expect(publish({ line: "Chase late bills." })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(
      publish({ color: "#123456", example: "chase a late bill", line: "Chase late bills." }),
    ).resolves.toMatchObject({ kept: ["line"], status: "published" });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      company: { color: "#123456" },
      page: { example: "chase a late bill", line: "Get paid on time." },
    });

    await expect(
      publishBrandPage({
        edit: { language: "en", set: { example: "x" }, was: {} },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("takes any other edit while a product is archived or a language is being written", async () => {
    const { organizationId, owner, page, product } = await companyWorld();
    await signInAs(owner);
    const other = await productFixture({ name: "Reminders", organizationId });

    const change = (edit: { [operation: string]: unknown; id: string; model: string }) =>
      publishBrandChanges({ input: { fixes: [{ changes: [edit] }] }, organizationId });

    await change({ archive: true, id: product.id, model: "Product" });

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "fr"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(
      publishBrandPage({
        edit: {
          language: "en",
          set: { color: "#123456", line: "Get paid on time." },
          was: { color: "#2f6f4f", line: page.line },
        },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(
      change({
        id: other.id,
        model: "ProductWord",
        set: { en: { line: "Reminds them for you." } },
      }),
    ).resolves.toMatchObject({ status: "published" });

    await expect(
      change({ id: product.id, model: "ProductWord", set: { en: { line: "New" } } }),
    ).resolves.toMatchObject({ message: expect.stringContaining("archived") });

    await change({ id: product.id, model: "Product", restore: true });

    await expect(
      db.query.productWords.findMany({
        columns: { line: true, productId: true },
        orderBy: { line: "asc" },
        where: { productId: { in: [other.id, product.id] } },
      }),
    ).resolves.toStrictEqual([
      { line: "Reminds them for you.", productId: other.id },
      { line: "Sends an invoice in a minute.", productId: product.id },
    ]);
  });

  it("refuses a logo that would blur or that no one can open", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    await expect(
      changeBrandLogo({ image: await square(32), organizationId }),
    ).resolves.toStrictEqual({ status: "tooSmall" });

    await expect(
      changeBrandLogo({ image: Buffer.from("not a picture"), organizationId }),
    ).resolves.toStrictEqual({ status: "unreadable" });
  });

  it("takes a company's own pages on social networks, one on each, and nothing else", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    const publish = (links: string[], was: string[] | null) =>
      publishBrandPage({
        edit: { language: "en", set: { links }, was: { links: was } },
        organizationId,
      });

    const linkedin = "https://www.linkedin.com/company/papertrail";

    await expect(
      publish([`${linkedin}?trk=share`, "http://x.com/papertrail"], null),
    ).resolves.toMatchObject({ status: "published" });

    const links = [linkedin, "https://x.com/papertrail"];

    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({ links });

    const refused = await Promise.all(
      [
        ["https://twitter.com/other", ...links],
        ["https://www.instagram.com/"],
        ["https://x.com.elsewhere.example/papertrail"],
      ].map((wrong) => publish(wrong, links)),
    );

    expect(refused).toStrictEqual(refused.map(() => ({ status: "invalid" })));
    await expect(publish([], null)).resolves.toStrictEqual({ status: "changed" });
    await expect(getBrandPage({ organizationId })).resolves.toMatchObject({ links });
  });
});
