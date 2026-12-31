import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { put } from "@vercel/blob";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { Response as FileResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type FontFace } from "./font-faces";
import { getDrawnLook } from "./get-company-look";
import { readWebsiteLook } from "./read-website-look";
import { saveWebsiteLook } from "./save-website-look";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));
vi.mock("@vercel/blob", async (original) => ({ ...(await original<object>()), put: vi.fn() }));
vi.mock("./read-website-look", () => ({ readWebsiteLook: vi.fn() }));

const FONT = join(import.meta.dirname, "../../library/drawings/page/fonts/geist-mono-latin.woff2");

const COLORS = { button: "#1f6b57", page: "#fbf7ef", text: "#22302b" };

const face: FontFace = {
  family: "__Halden_b91aa7",
  isSlanted: false,
  letters: [[0, 255]],
  urls: ["https://halden.example/halden.woff2"],
  weights: { from: 100, to: 900 },
};

const TYPEFACE = { faces: [face], family: face.family, kind: "sans" as const };

const READ = {
  colors: COLORS,
  corner: 0.2,
  dark: null,
  text: TYPEFACE,
  title: { ...TYPEFACE, tracking: -0.02, weight: 500 },
};

async function readSite(organizationId: string) {
  const [fonts, look] = await Promise.all([
    db.query.brandFonts.findMany({ where: { organizationId } }),
    getDrawnLook(organizationId),
  ]);

  return { fonts, look };
}

describe(saveWebsiteLook, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store");
    vi.mocked(readWebsiteLook).mockReset().mockResolvedValue(READ);

    vi.mocked(fetch).mockImplementation(async () => new FileResponse(await readFile(FONT)));

    vi.mocked(put)
      .mockReset()
      .mockImplementation(async (pathname) => ({
        contentDisposition: "",
        contentType: "font/woff2",
        downloadUrl: "",
        etag: "",
        pathname,
        url: `https://store.private.blob.vercel-storage.com/${pathname}`,
      }));
  });

  it("gives a page its website's colors, corners and typeface, kept once for the text and the title", async () => {
    const { organization } = await brandSiteFixture();
    await saveWebsiteLook(organization.id);

    const { fonts, look } = await readSite(organization.id);
    const [font] = fonts;

    expect(fonts).toHaveLength(1);
    expect(font?.name).toBe("Halden");

    expect(look).toMatchObject({
      colors: COLORS,
      corner: 8,
      text: { font: { files: [{ format: "woff2", url: `/look/${font?.id}/0` }] } },
      title: { font: { files: [{ letters: [[0, 255]] }] }, tracking: -20, weight: 500 },
    });
  });

  it("keeps the colors when the typeface can't be, and never writes over a look that's there", async () => {
    const { organization } = await brandSiteFixture();
    vi.mocked(put).mockRejectedValue(new Error("Store is down"));
    await saveWebsiteLook(organization.id);

    await expect(readSite(organization.id)).resolves.toMatchObject({
      fonts: [],
      look: { colors: COLORS, text: { font: null, kind: "sans" } },
    });

    vi.mocked(readWebsiteLook).mockResolvedValue({
      ...READ,
      colors: { ...COLORS, page: "#ff00ff" },
    });

    await saveWebsiteLook(organization.id);

    await expect(
      db
        .select({ look: tables.brandSites.look })
        .from(tables.brandSites)
        .where(eq(tables.brandSites.organizationId, organization.id)),
    ).resolves.toMatchObject([{ look: { colors: COLORS } }]);
  });
});
