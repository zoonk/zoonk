import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { type Box } from "./places.mts";

/** Chosen to stand out on Zoonk's light and dark screens, whose accents are blue and neutral. */
const MARK = "#e6007e";

const SHEET = "#eef0f3";
const LABEL = "#1d1f24";
const EDGE = "#c9ccd2";

/**
 * In the shot's CSS pixels: a crop up to this wide sits beside its other side, which a PR body
 * (about 780 to 880 CSS px wide) still shows near the screen's own size, as a phone's full width
 * does. A wider crop goes above its other side.
 */
const BESIDE_WIDTH = 440;

/** Crops show at two device pixels per CSS pixel or more, so a 1× laptop shot's text reads as clearly as a phone's. */
const LEAST_SCALE = 2;

/** In CSS pixels of the shot, like the spacing below. */
const LABEL_SIZE = 14;
const LABEL_LINE = 1.8;
const LABEL_BASELINE = 1.25;
const GAP = 16;
const PADDING = 16;
const BETWEEN_PLACES = 32;
const OUTLINE = 2;
const OUTLINE_CORNER = 4;

type Side = "after" | "before";
type Crop = { buffer: Buffer; height: number; width: number };

const LABELS: Record<Side, string> = { after: "After", before: "Before" };

/** What `box` covers of the shot, on the sheet's color where the shot is smaller than the box. */
async function cropOf({
  box,
  file,
  zoom,
}: {
  box: Box;
  file: string;
  zoom: number;
}): Promise<Crop> {
  const { height, width } = await sharp(file).metadata();
  const right = Math.min(width, box.x + box.width);
  const bottom = Math.min(height, box.y + box.height);

  const canvas = sharp({
    create: { background: SHEET, channels: 4, height: box.height, width: box.width },
  });

  const inside =
    right > box.x && bottom > box.y
      ? [
          {
            input: await sharp(file)
              .extract({ height: bottom - box.y, left: box.x, top: box.y, width: right - box.x })
              .toBuffer(),
            left: 0,
            top: 0,
          },
        ]
      : [];

  const flat = await canvas.composite(inside).png().toBuffer();

  const buffer =
    zoom === 1
      ? flat
      : await sharp(flat)
          .resize(box.width * zoom, box.height * zoom, { kernel: "nearest" })
          .png()
          .toBuffer();

  return { buffer, height: box.height * zoom, width: box.width * zoom };
}

function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function labelSvg({ text, size, width }: { size: number; text: string; width: number }): Buffer {
  const height = Math.round(size * LABEL_LINE);

  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><text x="0" y="${Math.round(size * LABEL_BASELINE)}" font-family="-apple-system, 'Helvetica Neue', Arial, sans-serif" font-size="${size}" font-weight="600" fill="${LABEL}">${escapeText(text)}</text></svg>`,
  );
}

type Placed = { input: Buffer; left: number; top: number };
type Block = { height: number; parts: Placed[]; width: number };

async function framed(crop: Crop, edge: number): Promise<Buffer> {
  return sharp({
    create: {
      background: EDGE,
      channels: 4,
      height: crop.height + edge * 2,
      width: crop.width + edge * 2,
    },
  })
    .composite([{ input: crop.buffer, left: edge, top: edge }])
    .png()
    .toBuffer();
}

/** One place's before and after, labeled: side by side when both fit the sheet, stacked otherwise. */
async function placeBlock({
  crops,
  unit,
}: {
  crops: Record<Side, Crop>;
  unit: number;
}): Promise<Block> {
  const gap = GAP * unit;
  const labelSize = LABEL_SIZE * unit;
  const labelHeight = Math.round(labelSize * LABEL_LINE);
  const edge = Math.max(1, Math.round(unit / 2));
  const cellWidth = crops.before.width + edge * 2;
  const cellHeight = labelHeight + crops.before.height + edge * 2;
  const beside = crops.before.width <= BESIDE_WIDTH * unit;

  const corners: Record<Side, { left: number; top: number }> = {
    after: beside ? { left: cellWidth + gap, top: 0 } : { left: 0, top: cellHeight + gap },
    before: { left: 0, top: 0 },
  };

  const parts = await Promise.all(
    (["before", "after"] as const).map(async (side) => {
      const { left, top } = corners[side];

      return [
        { input: labelSvg({ size: labelSize, text: LABELS[side], width: cellWidth }), left, top },
        { input: await framed(crops[side], edge), left, top: top + labelHeight },
      ];
    }),
  );

  return {
    height: beside ? cellHeight : cellHeight * 2 + gap,
    parts: parts.flat(),
    width: beside ? cellWidth * 2 + gap : cellWidth,
  };
}

/**
 * The places that changed, each as its before beside (or above) its after, zoomed so small text
 * reads at a glance: the first picture a reviewer sees of the pair.
 */
async function writeFocusSheet({
  after,
  before,
  file,
  places,
  scale,
}: {
  after: string;
  before: string;
  file: string;
  places: Box[];
  scale: number;
}) {
  const zoom = Math.max(1, Math.ceil(LEAST_SCALE / scale));
  const unit = scale * zoom;
  const padding = PADDING * unit;
  const between = BETWEEN_PLACES * unit;
  const blocks: Block[] = [];

  for (const box of places) {
    // oxlint-disable-next-line no-await-in-loop -- Each crop decodes a full shot, so places go one at a time.
    const [beforeCrop, afterCrop] = await Promise.all([
      cropOf({ box, file: before, zoom }),
      cropOf({ box, file: after, zoom }),
    ]);

    // oxlint-disable-next-line no-await-in-loop -- Follows its crops.
    blocks.push(await placeBlock({ crops: { after: afterCrop, before: beforeCrop }, unit }));
  }

  const width = Math.max(...blocks.map((block) => block.width)) + padding * 2;

  const height =
    blocks.reduce((sum, block) => sum + block.height, 0) +
    between * (blocks.length - 1) +
    padding * 2;

  const tops = blocks.map(
    (_, index) =>
      padding + blocks.slice(0, index).reduce((sum, block) => sum + block.height + between, 0),
  );

  const composite = blocks.flatMap((block, index) =>
    block.parts.map((part) => ({
      input: part.input,
      left: padding + part.left,
      top: (tops[index] ?? 0) + part.top,
    })),
  );

  await mkdir(dirname(file), { recursive: true });

  await sharp({ create: { background: SHEET, channels: 4, height, width } })
    .composite(composite)
    .png()
    .toFile(file);
}

/** The whole shot with each changed place outlined, so a reviewer sees where on the screen the sheet's crops sit. */
async function writeMarkedShot({
  file,
  places,
  scale,
  shot,
}: {
  file: string;
  places: Box[];
  scale: number;
  shot: string;
}) {
  const { height, width } = await sharp(shot).metadata();
  const stroke = OUTLINE * scale;

  const rects = places
    .map((box) => {
      const x = Math.max(stroke / 2, box.x);
      const y = Math.max(stroke / 2, box.y);
      const right = Math.min(width - stroke / 2, box.x + box.width);
      const bottom = Math.min(height - stroke / 2, box.y + box.height);

      return right > x && bottom > y
        ? `<rect x="${x}" y="${y}" width="${right - x}" height="${bottom - y}" rx="${OUTLINE_CORNER * scale}" fill="none" stroke="${MARK}" stroke-width="${stroke}"/>`
        : "";
    })
    .join("");

  await mkdir(dirname(file), { recursive: true });

  await sharp(shot)
    .composite([
      {
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rects}</svg>`,
        ),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toFile(file);
}

export type PairPictures = { after: string; before: string; focus: string };

/**
 * Writes `<stem>.focus.png`, the sheet of what changed, and the two shots outlined, under `out`.
 * Returns their paths, or nothing when the change covers the whole screen and the shots say it best.
 */
export async function writePairPictures({
  after,
  before,
  out,
  places,
  scale,
  stem,
}: {
  after: string;
  before: string;
  out: string;
  places: Box[];
  scale: number;
  stem: string;
}): Promise<PairPictures | undefined> {
  if (places.length === 0) {
    return undefined;
  }

  const pictures = {
    after: join(out, `${stem}.after.png`),
    before: join(out, `${stem}.before.png`),
    focus: join(out, `${stem}.focus.png`),
  };

  await writeFocusSheet({ after, before, file: pictures.focus, places, scale });
  await writeMarkedShot({ file: pictures.before, places, scale, shot: before });
  await writeMarkedShot({ file: pictures.after, places, scale, shot: after });

  return pictures;
}
