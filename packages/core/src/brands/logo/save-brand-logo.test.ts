import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import sharp from "sharp";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { listOwedLogos, saveBrandLogo } from "./save-brand-logo";

vi.mock(import("../../images/upload-image"), () => ({
  uploadImage: ({ fileName }: { fileName: string }) =>
    Promise.resolve({ data: `https://pictures.example/${fileName}`, error: null }),
}));

async function company(data: { logo?: string; logoOwedAt?: Date | null } = {}) {
  const id = randomUUID();

  await db
    .insert(tables.organizations)
    .values({ ...data, domain: `fern${id}.com`, id, name: "Fern", slug: `fern-${id}` });

  await db
    .insert(tables.brandSites)
    .values({
      claimedAt: new Date(),
      languages: ["en"],
      organizationId: id,
      previewKey: id,
      state: "ready",
    });

  return id;
}

function readCompany(id: string) {
  return db.query.organizations
    .findFirst({
      columns: { logo: true, logoOwedAt: true },
      where: { id },
      with: { brandSite: { columns: { color: true } } },
    })
    .then(foundRow);
}

async function siteShows(path: string) {
  const icon = await sharp({
    create: { background: "#1f7a4d", channels: 3, height: 180, width: 180 },
  })
    .png()
    .toBuffer();

  vi.mocked(fetch).mockImplementation(async (url) =>
    typeof url === "string" && url.endsWith(path)
      ? new PageResponse(new Uint8Array(icon), { headers: { "content-type": "image/png" } })
      : new PageResponse("", { status: 404 }),
  );
}

describe(saveBrandLogo, () => {
  it("gives a page made without a logo the one its site shows, its owner's page included", async () => {
    const id = await company();

    await expect(listOwedLogos()).resolves.toContain(id);

    await siteShows("/nothing");
    await saveBrandLogo(id);

    await expect(readCompany(id)).resolves.toMatchObject({ logo: null });
    await expect(listOwedLogos()).resolves.toContain(id);

    await siteShows("/apple-touch-icon.png");
    await saveBrandLogo(id);

    await expect(readCompany(id)).resolves.toStrictEqual({
      brandSite: { color: expect.stringMatching(/^#1f7a4/u) },
      logo: `https://pictures.example/brands/${id}/logo.webp`,
      logoOwedAt: null,
    });
  });

  it("also fetches the logo and color for an older unclaimed page after its links were found", async () => {
    const id = randomUUID();

    await db
      .insert(tables.organizations)
      .values({
        domain: `fern${id}.com`,
        id,
        links: [],
        logoOwedAt: new Date(Date.now() - 10 * MS_PER_DAY),
        name: "Fern",
        slug: `fern-${id}`,
      });

    await db
      .insert(tables.brandLookups)
      .values({
        finishedAt: new Date(),
        key: randomUUID(),
        organizationId: id,
        runId: randomUUID(),
      });

    await expect(listOwedLogos()).resolves.toContain(id);

    await siteShows("/apple-touch-icon.png");
    await saveBrandLogo(id);

    await expect(db.query.organizations.findFirst({ where: { id } })).resolves.toMatchObject({
      logo: `https://pictures.example/brands/${id}/logo.webp`,
      logoColor: expect.stringMatching(/^#1f7a4/u),
      logoOwedAt: null,
    });
  });

  it("never brings back a logo the company took off, and stops asking after a week", async () => {
    const removed = await company({ logoOwedAt: null });
    const old = await company({ logoOwedAt: new Date(Date.now() - 8 * MS_PER_DAY) });
    await siteShows("/apple-touch-icon.png");
    await saveBrandLogo(removed);

    await expect(readCompany(removed)).resolves.toMatchObject({ logo: null });

    const owed = await listOwedLogos();

    expect(owed).not.toContain(removed);
    expect(owed).not.toContain(old);
  });
});
