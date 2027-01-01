import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { fetchDocument } from "../../../library/sources/fetch-document";
import { openPagePictures } from "./open-page-pictures";

vi.mock("../../../library/sources/fetch-document", { spy: true });

const SITE = "https://help.example.com";
const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"/>`;

describe(openPagePictures, () => {
  it("opens a page's real pictures, AVIF too, and never draws one", async () => {
    const avif = await sharp({
      create: { background: "#446", channels: 3, height: 400, width: 600 },
    })
      .avif()
      .toBuffer();

    const files = new Map<string, Uint8Array>([
      [`${SITE}/drawing.png`, Buffer.from(DRAWING)],
      [`${SITE}/sent.png`, avif],
    ]);

    vi.mocked(fetchDocument).mockImplementation(async (url) => {
      const bytes = files.get(url);

      if (!bytes) {
        throw new Error(`Nothing at ${url}`);
      }

      return { bytes, charset: null, contentType: "image/png", url };
    });

    const kept: (string | undefined)[] = [];

    const opened = await openPagePictures({
      keep: async (picture) => {
        kept.push((await sharp(picture).metadata()).format);
        return `id-${kept.length}`;
      },
      most: 24,
      pages: [
        {
          text: `![A drawing](${SITE}/drawing.png)\nPress Send.\n\n![Sent](/sent.png)\n![Gone](${SITE}/gone.png)\nHere it is.\n\n\`\`\`md\n![Sent](/sent.png)\n\`\`\`\n\nWrite \`![Sent](/sent.png)\`.`,
          url: `${SITE}/send`,
        },
      ],
    });

    expect(kept).toStrictEqual(["png"]);

    // A picture written in code is code.
    expect(opened).toStrictEqual({
      pages: [
        {
          text: "A drawing\nPress Send.\n\n[picture 1] Sent\nGone\nHere it is.\n\n```md\n![Sent](/sent.png)\n```\n\nWrite `![Sent](/sent.png)`.",
          url: `${SITE}/send`,
        },
      ],
      pictureIds: ["id-1"],
    });
  });
});
