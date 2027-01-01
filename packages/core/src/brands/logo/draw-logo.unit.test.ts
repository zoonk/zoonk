import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { drawLogo } from "./draw-logo";

const EDGE = 64;
const HEADER = 22;

function svg(body: string) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${EDGE}" height="${EDGE}">${body}</svg>`,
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

/** A red square in the middle of a wide picture. */
async function drawWide(background: string) {
  const picture = await sharp({ create: { background, channels: 3, height: 100, width: 300 } })
    .composite([
      {
        input: { create: { background: "#c80000", channels: 3, height: 60, width: 60 } },
        left: 120,
        top: 20,
      },
    ])
    .png()
    .toBuffer();

  return drawLogo(picture, { crops: true });
}

const CORNER = { x: 0, y: 0 };
const MIDDLE = { x: 0.5, y: 0.5 };

const FILTER = `<filter id="f"><feGaussianBlur stdDeviation="500"/></filter><rect filter="url(#f)"/>`;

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

  it.each([
    ["a filter", svg(FILTER)],
    ["a filter in a compressed file", gzipSync(svg(FILTER))],
    ["a drawing inside it", svg(`<image href="data:image/svg+xml;base64,PHN2Zy8+"/>`)],
    ["a style split in two", svg("<style>rect{fil<![CDATA[ter]]>:blur(500px)}</style><rect/>")],
    ["a filter after a long blank", Buffer.concat([Buffer.alloc(200, " "), svg(FILTER)])],
    ["dashes", svg(`<path d="M0 0H64V64Z" stroke="red" stroke-dasharray=".1"/>`)],
    ["a mask of a mask", svg(`<mask id="m"><g mask="url(#m)"/></mask><rect mask="url(#m)"/>`)],
    [
      "another file",
      svg(`<xi:include xmlns:xi="http://www.w3.org/2001/XInclude" href="file:///etc/hosts"/>`),
    ],
  ])("refuses an SVG with %s, which could hold the server for minutes", async (_, file) => {
    await expect(drawLogo(file)).rejects.toThrow("plain shapes");
  });

  it("cuts a product's photo to the square, and still leaves room around its icon", async () => {
    const [photo, icon] = await Promise.all([drawWide("#0000c8"), drawWide("#ffffff")]);

    const [side, middle] = await Promise.all([
      colorAt(photo.image, CORNER),
      colorAt(photo.image, MIDDLE),
    ]);

    expect(side.blue).toBeGreaterThan(150);
    expect(middle.red).toBeGreaterThan(150);
    expect(photo.edge).toBe(100);

    const corner = await colorAt(icon.image, CORNER);

    expect(Math.min(corner.red, corner.green, corner.blue)).toBeGreaterThan(250);
  });
});
