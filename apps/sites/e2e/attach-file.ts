import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";

const ANY_ORIGIN = {
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-allow-origin": "*",
};

/**
 * Picks a file in the page's box. Only Vercel's private store and the reading of the file are stood
 * in for, since a test has neither: the file belongs to the guest its attaching made, on this site.
 */
export async function attachTable({
  name,
  organizationId,
  page,
  table,
}: {
  name: string;
  organizationId: string;
  page: Page;
  table: string;
}) {
  const store = Buffer.from(JSON.stringify({ storeId: "store_test" })).toString("base64url");

  await page.route("**/v1/uploads/tokens", (route) =>
    route.fulfill({
      json: {
        presignedUrlPayload: { delegationToken: `${store}.test`, params: {}, signature: "test" },
        type: "blob.generate-presigned-url",
      },
    }),
  );

  await page.route("https://vercel.com/api/blob/**", (route) =>
    route.fulfill({ headers: ANY_ORIGIN, json: {} }),
  );

  await page.route("**/v1/uploads", async (route) => {
    const { cookie = "" } = await route.request().allHeaders();
    const token = /session_token=(?<token>[^.;]+)/u.exec(cookie)?.groups?.token ?? "";

    const { userId } = await prisma.session.findUniqueOrThrow({
      where: { token: decodeURIComponent(token) },
    });

    const source = await prisma.source.create({
      data: {
        contentHash: randomUUID(),
        extractedText: table,
        fetchedAt: new Date(),
        identityKey: `upload:${randomUUID()}`,
        kind: "upload",
        language: "en",
        mimeType: "text/csv",
        ownerId: userId,
        title: name,
        visibility: "private",
      },
    });

    await prisma.learnerSource.create({
      data: { organizationIds: [organizationId], origin: "upload", sourceId: source.id, userId },
    });

    await route.fulfill({
      json: { source: { id: source.id, readStatus: "readable", title: name } },
      status: 201,
    });
  });

  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ buffer: Buffer.from(table), mimeType: "text/csv", name });
}
