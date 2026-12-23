import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { productFixture } from "@zoonk/testing/fixtures/products";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { changeBrandLogo } from "./change-brand-logo";
import { drawBrandPiece } from "./draw-brand-piece";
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
      edit: {
        language: "en",
        set: { question: "Who owes you money?" },
        was: { question: "What's slowing down your invoices?" },
      },
      organizationId,
    });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      page: { question: "Who owes you money?" },
    });

    await expect(
      undoBrandChanges({
        input: { batchId: "batchId" in published ? published.batchId : randomUUID() },
        organizationId,
      }),
    ).resolves.toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      page: { question: "What's slowing down your invoices?" },
    });
  });

  it("keeps the name and the logo to admins of a company that pays", async () => {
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

    await prisma.subscription.deleteMany({ where: { referenceId: organizationId } });

    await expect(changeBrandLogo({ image: null, organizationId })).resolves.toStrictEqual({
      status: "subscriptionNeeded",
    });

    await expect(drawBrandPiece({ organizationId, piece: {} })).resolves.toStrictEqual({
      status: "subscriptionNeeded",
    });
  });

  it("keeps what someone else wrote meanwhile, and publishes the rest", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    // Both opened the form before either published.
    const was = {
      color: "#2f6f4f",
      example: "get paid by my customers on time",
      question: "What's slowing down your invoices?",
    };

    const publish = (set: { color?: string; example?: string; question?: string }) =>
      publishBrandPage({ edit: { language: "en", set, was }, organizationId });

    await expect(publish({ question: "Who owes you money?" })).resolves.toMatchObject({
      status: "published",
    });

    await expect(publish({ question: "Which bill is late?" })).resolves.toStrictEqual({
      status: "changed",
    });

    await expect(
      publish({ color: "#123456", example: "chase a late bill", question: "Which bill is late?" }),
    ).resolves.toMatchObject({ kept: ["question"], status: "published" });

    await expect(getBrandPage({ language: "en", organizationId })).resolves.toMatchObject({
      company: { color: "#123456" },
      page: { example: "chase a late bill", question: "Who owes you money?" },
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

    await prisma.brandSite.update({ data: { languages: ["en", "fr"] }, where: { organizationId } });

    await expect(
      publishBrandPage({
        edit: {
          language: "en",
          set: { color: "#123456", question: "Who owes you money?" },
          was: { color: "#2f6f4f", question: page.question },
        },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const lines = [{ line: "Reminds them for you.", productId: other.id }];
    await change({ id: page.id, model: "BrandPage", set: { productLines: lines } });

    await expect(
      prisma.brandPage.findUniqueOrThrow({ where: { id: page.id } }),
    ).resolves.toMatchObject({
      productLines: [...lines, { line: "Sends an invoice in a minute.", productId: product.id }],
    });

    await change({ archive: true, id: other.id, model: "Product" });
    await change({ id: product.id, model: "Product", restore: true });
    const third = await productFixture({ name: "Reports", organizationId });
    await change({ archive: true, id: third.id, model: "Product" });

    await expect(
      change({
        id: page.id,
        model: "BrandPage",
        set: { productLines: [{ line: "New", productId: third.id }] },
      }),
    ).resolves.toMatchObject({ message: expect.stringContaining("Reports is archived") });
  });

  it("refuses a logo that would blur or that isn't made of pixels", async () => {
    const { organizationId, owner } = await companyWorld();
    await signInAs(owner);

    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200"/></svg>',
    );

    await expect(
      changeBrandLogo({ image: await square(32), organizationId }),
    ).resolves.toStrictEqual({ status: "tooSmall" });

    await expect(changeBrandLogo({ image: svg, organizationId })).resolves.toStrictEqual({
      status: "unreadable",
    });
  });
});
