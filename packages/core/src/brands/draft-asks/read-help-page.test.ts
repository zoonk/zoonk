import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { fetchDocument } from "../../library/sources/fetch-document";
import { readHelpPage } from "./read-help-page";

vi.mock("../../library/sources/fetch-document", { spy: true });

const PAGE = "https://help.example.com/send";

/** A page whose first picture is really a drawing, which can take a server minutes to draw. */
const HTML = `<article><h1>Send an invoice</h1>
<img src="/drawing.png" width="600"><p>Press Send.</p>
<img src="/sent.png" width="600"><p>Here it is.</p></article>`;

const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"/>`;

describe(readHelpPage, () => {
  it("opens a page's real pictures, AVIF too, and never draws one", async () => {
    const avif = await sharp({
      create: { background: "#446", channels: 3, height: 400, width: 600 },
    })
      .avif()
      .toBuffer();

    const files = new Map<string, { bytes: Uint8Array; contentType: string }>([
      [PAGE, { bytes: Buffer.from(HTML), contentType: "text/html" }],
      [
        "https://help.example.com/drawing.png",
        { bytes: Buffer.from(DRAWING), contentType: "image/png" },
      ],
      ["https://help.example.com/sent.png", { bytes: avif, contentType: "image/png" }],
    ]);

    vi.mocked(fetchDocument).mockImplementation(async (url) => {
      const file = files.get(url);

      if (!file) {
        throw new Error(`Nothing at ${url}`);
      }

      return { charset: null, url, ...file };
    });

    const page = await readHelpPage({
      keep: async (picture) => sharp(picture).metadata(),
      url: PAGE,
    });

    expect(page?.pictures).toMatchObject([{ format: "png", height: 400, width: 600 }]);
    expect(page?.text).toMatch(/Press Send\.\s+\[picture 1\]\s+Here it is\./u);
  });
});
