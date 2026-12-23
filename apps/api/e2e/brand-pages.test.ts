import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { BRAND_PAGES_SECRET_HEADER } from "@zoonk/utils/shared-secret";

test("only the landing server can open a preview and a takedown survives a repeat", async ({
  request,
}) => {
  const slug = `paper-${randomUUID()}`;
  const domain = `${slug}.com`;
  const previewKey = randomUUID();

  const organization = await prisma.organization.create({
    data: {
      brandSite: { create: { languages: ["en"], previewKey, state: "ready" } },
      domain,
      name: "Paper Pond",
      slug,
    },
  });

  const path = "/internal/brand-pages";
  const headers = { [BRAND_PAGES_SECRET_HEADER]: "e2e-brand-pages" };
  const data = { locale: "en", website: `https://www.${domain}/products` };
  const unauthorized = await request.post(path, { data });

  expect(unauthorized.status()).toBe(401);

  const forged = await request.post(`${path}/start`, {
    data: { jobs: [{ language: "en", organizationId: organization.id }] },
    headers,
  });

  expect(forged.status()).toBe(401);

  const refused = await request.post(path, {
    data: { ...data, website: "http://127.0.0.1" },
    headers,
  });

  expect(refused.status()).toBe(400);

  const response = await request.post(path, { data, headers });

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ url: `https://${slug}.zoonk.app/open/${previewKey}` });

  await prisma.brandSite.update({
    data: { removedAt: new Date() },
    where: { organizationId: organization.id },
  });

  const removed = await request.post(path, { data, headers });

  expect(removed.status()).toBe(400);
});
