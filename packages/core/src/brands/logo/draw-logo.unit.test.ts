import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, onTestFinished } from "vitest";
import { drawLogo } from "./draw-logo";

const EDGE = 64;
const HEADER = 22;

function svg(body: string) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${EDGE}" height="${EDGE}">${body}</svg>`,
  );
}

function ico(picture: Buffer) {
  const header = Buffer.alloc(HEADER);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(EDGE, 6);
  header.writeUInt8(EDGE, 7);
  header.writeUInt32LE(picture.length, 14);
  header.writeUInt32LE(HEADER, 18);
  return Buffer.concat([header, picture]);
}

/** The old kind of `.ico` picture: bottom row first, blue before red. Red above, blue below. */
function bitmap() {
  const info = Buffer.alloc(40);
  info.writeUInt32LE(40, 0);
  info.writeInt32LE(EDGE, 4);
  info.writeInt32LE(EDGE * 2, 8);
  info.writeUInt16LE(1, 12);
  info.writeUInt16LE(32, 14);
  const half = (EDGE * EDGE) / 2;

  return Buffer.concat([
    info,
    Buffer.alloc(half * 4, Buffer.from([200, 0, 0, 255])),
    Buffer.alloc(half * 4, Buffer.from([0, 0, 200, 255])),
  ]);
}

async function colorAt(image: Buffer, { x, y }: { x: number; y: number }) {
  const { height, width } = await sharp(image).metadata();

  const [red = 0, green = 0, blue = 0] = await sharp(image)
    .extract({
      height: 1,
      left: Math.floor((width - 1) * x),
      top: Math.floor((height - 1) * y),
      width: 1,
    })
    .raw()
    .toBuffer();

  return { blue, green, red };
}

const CORNER = { x: 0, y: 0 };
const MIDDLE = { x: 0.5, y: 0.5 };

describe(drawLogo, () => {
  it.each(["png", "bitmap"])("opens an .ico that holds a %s", async (kind) => {
    const { image } = await drawLogo(
      ico(
        kind === "png"
          ? await sharp(svg(`<rect width="64" height="64" fill="#c80000"/>`)).png().toBuffer()
          : bitmap(),
      ),
    );

    const top = await colorAt(image, { x: 0.5, y: 0.1 });

    expect(top.red).toBeGreaterThan(150);
    expect(top.blue).toBeLessThan(60);
  });

  it("puts a white logo on dark, where it would vanish on the page's white", async () => {
    const { image } = await drawLogo(svg(`<circle cx="32" cy="32" r="20" fill="#fff"/>`));

    const [corner, middle] = await Promise.all([colorAt(image, CORNER), colorAt(image, MIDDLE)]);

    expect(corner.red).toBeLessThan(60);
    expect(middle.red).toBeGreaterThan(240);
  });

  it("keeps a shape cut out of a logo", async () => {
    const cross = `<path fill="#1f7a4d" fill-rule="evenodd" d="M0 0H64V64H0ZM28 12H36V52H28Z"/>`;
    const { image } = await drawLogo(svg(cross));

    const [side, middle] = await Promise.all([
      colorAt(image, { x: 0.1, y: 0.5 }),
      colorAt(image, MIDDLE),
    ]);

    expect(side.red).toBeLessThan(80);
    expect(middle.red).toBeGreaterThan(240);
  });

  it("refuses a blank picture", async () => {
    await expect(drawLogo(svg(`<rect width="64" height="64" fill="#fff"/>`))).rejects.toThrow(
      "nothing to see",
    );
  });

  it("refuses an SVG with filters, which can hold the server for minutes", async () => {
    const filter = `<filter id="f"><feGaussianBlur stdDeviation="500"/></filter><rect filter="url(#f)"/>`;

    await expect(drawLogo(svg(filter))).rejects.toThrow("too long");
    await expect(drawLogo(gzipSync(svg(filter)))).rejects.toThrow("too long");
  });

  it("never opens a file of ours that an SVG points at", async () => {
    const folder = await mkdtemp(join(tmpdir(), "logo-"));
    onTestFinished(() => rm(folder, { recursive: true }));
    const secret = join(folder, "secret.png");

    await writeFile(
      secret,
      await sharp(svg(`<rect width="64" height="64" fill="#c80000"/>`)).png().toBuffer(),
    );

    const { image } = await drawLogo(
      svg(
        `<rect width="64" height="64" fill="#0000c8"/><image width="64" height="64" xlink:href="${pathToFileURL(secret).href}"/>`,
      ),
    );

    const middle = await colorAt(image, MIDDLE);

    expect(middle.red).toBeLessThan(60);
  });
});
