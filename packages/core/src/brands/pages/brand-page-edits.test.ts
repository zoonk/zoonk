import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { undoBrandChanges } from "../changes/publish-brand-changes";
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
      edit: { language: "en", question: "Who owes you money?" },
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
      publishBrandPage({ edit: { language: "en", name: "Mine now" }, organizationId }),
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
