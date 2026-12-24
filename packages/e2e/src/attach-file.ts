import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { newSource, prisma } from "@zoonk/db";

const ANY_ORIGIN = {
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-allow-origin": "*",
};

/**
 * Picks a file in the page's box. Only Vercel's private store and the reading of the file are stood
 * in for, since a test has neither: the file belongs to the guest its attaching made, on the
 * company's site when `organizationId` names one.
 */
export async function attachFile({
  file,
  organizationId,
  page,
  text,
}: {
  file: { buffer: Buffer; mimeType: string; name: string };
  organizationId?: string;
  page: Page;
  text: string;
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
    const cookies = await page.context().cookies(route.request().url());
    const session = cookies.find((cookie) => cookie.name.endsWith("session_token"));
    const [token = ""] = session?.value.split(".") ?? [];

    const { userId } = await prisma.orm.public.Session.where({
      token: decodeURIComponent(token),
    }).firstOrThrow();

    const source = await prisma.orm.public.Source.create(
      newSource({
        contentHash: randomUUID(),
        extractedText: text,
        fetchedAt: new Date(),
        identityKey: `upload:${randomUUID()}`,
        kind: "upload",
        language: "en",
        mimeType: file.mimeType,
        ownerId: userId,
        title: file.name,
        visibility: "private",
      }),
    );

    await prisma.orm.public.LearnerSource.create({
      organizationIds: organizationId ? [organizationId] : [],
      origin: "upload",
      sourceId: source.id,
      userId,
    });

    await route.fulfill({
      json: { source: { id: source.id, readStatus: "readable", title: file.name } },
      status: 201,
    });
  });

  await page.locator('input[type="file"]').first().setInputFiles(file);
}
