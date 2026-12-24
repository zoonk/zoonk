import { FRAMES_TO_SETTLE, findRowsToCut } from "@/lib/tests/pile";
import { FIRST_BLANK } from "@zoonk/core/schools/tests/test-rules";
import { type GrayImage, toGray } from "@zoonk/paper-scan/gray-image";
import { hasInk } from "@zoonk/paper-scan/has-ink";
import { ROW, type SheetPage } from "@zoonk/paper-scan/layout-sheet";
import { cutOut, findSheet, readSheet } from "@zoonk/paper-scan/read-sheet";

type Point = { x: number; y: number };

type SheetRow = {
  /** The filled bubble, from the first. Null for a blank or a doubt. */
  answer: number | null;
  /** Where each one is in the frame. */
  bubbles: Point[];
  isDoubtful: boolean;
  number: number;
  /** The row itself, as a picture to look at. Empty for one that's clear and says what earlier frames did. */
  piece: string;
};

/** One page of one student's sheet, as a frame shows it. */
export type SheetReading = {
  /** The top of a sheet printed with no name, where its student wrote one. Null for any other. */
  nameStrip: string | null;
  /** The page's corners in the frame. */
  outline: Point[];
  page: number;
  rows: SheetRow[];
  sheet: number;
  variant: string;
  /** What's in each box to write in, as a picture. Null for an empty one. */
  written: { number: number; picture: string | null }[];
};

export type SheetsReading = {
  height: number;
  /** Null when no sheet is in sight. `otherTest` is the number of a test that isn't this one. */
  seen: { otherTest: number } | SheetReading | null;
  width: number;
};

/** The test whose sheets these are, sent once before the first frame. */
export type SheetsToRead = { pages: Record<string, SheetPage[]>; test: number };

const PICTURE_QUALITY = 0.7;
/** A pixel's highest byte, full. */
const OPAQUE = 4_278_190_080;
const GRAY = 0x01_01_01;
/** The question's number, left of its bubbles, so a person knows which row they look at. */
const NUMBER_WIDTH = 10;
const AROUND = 1.3;
/** With a little of the rows above and below, as an eye needs. */
const PIECE_HEIGHT = ROW * AROUND;

let reading: SheetsToRead | null = null;
/** What the last frames of the page in sight said, so a row they read apart is cut out to be looked at. */
let lately: { frames: { answer: number | null; isDoubtful: boolean }[][]; key: string } | null =
  null;

let canvas: OffscreenCanvas | null = null;

async function toPicture({ data, height, width }: GrayImage): Promise<string> {
  const drawn = new OffscreenCanvas(width, height);
  const pixels = new ImageData(width, height);
  const colors = new Uint32Array(pixels.data.buffer);

  // One write a pixel instead of four: red, green and blue the same, and nothing seen through.
  for (const [index, gray] of data.entries()) {
    colors[index] = OPAQUE + gray * GRAY;
  }

  drawn.getContext("2d")?.putImageData(pixels, 0, 0);
  const blob = await drawn.convertToBlob({ quality: PICTURE_QUALITY, type: "image/webp" });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = bytes.reduce((all, byte) => all + String.fromCodePoint(byte), "");
  return `data:${blob.type};base64,${btoa(text)}`;
}

async function readFrame(image: GrayImage): Promise<SheetsReading["seen"]> {
  const found = findSheet(image);

  if (!found || !reading) {
    return null;
  }

  const { code, toPicture: toFrame } = found;

  if (code.test !== reading.test) {
    return { otherTest: code.test };
  }

  const variant = String.fromCodePoint(code.version);
  const page = reading.pages[variant]?.find((one) => one.page === code.page);

  if (!page) {
    return null;
  }

  const { questions, written } = readSheet({ image, page, toPicture: toFrame });

  const key = `${code.student}:${code.page}`;
  const before = lately?.key === key ? lately.frames : [];
  const toCut = findRowsToCut({ before, rows: questions });
  lately = { frames: [...before, questions].slice(-FRAMES_TO_SETTLE), key };

  const rows = questions.map(async ({ answer, bubbles, isDoubtful, number }, index) => {
    const spots = page.bubbles[index]?.bubbles ?? [];
    const [first] = spots;
    const last = spots.at(-1);

    const piece =
      toCut.has(index) && first && last
        ? await toPicture(
            cutOut({
              box: {
                height: PIECE_HEIGHT,
                width: last.x - first.x + NUMBER_WIDTH + ROW,
                x: first.x - NUMBER_WIDTH,
                y: first.y - PIECE_HEIGHT / 2,
              },
              image,
              toPicture: toFrame,
            }),
          )
        : "";

    return { answer, bubbles: bubbles.map(({ place }) => place), isDoubtful, number, piece };
  });

  return {
    nameStrip:
      code.student >= FIRST_BLANK
        ? await toPicture(cutOut({ box: page.header, image, toPicture: toFrame }))
        : null,
    outline: [
      toFrame(0, 0),
      toFrame(page.width, 0),
      toFrame(page.width, page.height),
      toFrame(0, page.height),
    ],
    page: code.page,
    rows: await Promise.all(rows),
    sheet: code.student,
    variant,
    written: await Promise.all(
      written.map(async ({ number, picture }) => ({
        number,
        picture: hasInk(picture) ? await toPicture(picture) : null,
      })),
    ),
  };
}

async function tellPage(frame: ImageBitmap): Promise<void> {
  const { height, width } = frame;

  if (canvas?.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height);
  }

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(frame, 0, 0);
  frame.close();

  const pixels = context?.getImageData(0, 0, width, height);
  const seen = pixels ? await readFrame(toGray(pixels)) : null;
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A worker answers only the page that made it.
  globalThis.postMessage({ height, seen, width } satisfies SheetsReading);
}

globalThis.addEventListener("message", ({ data }: MessageEvent<ImageBitmap | SheetsToRead>) => {
  if (data instanceof ImageBitmap) {
    void tellPage(data);
  } else {
    reading = data;
  }
});
