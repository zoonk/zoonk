import sharp from "sharp";
import { expect, test } from "vitest";
import { compareShots } from "./compare.mts";

type Bar = { color?: string; height?: number; width: number; x: number; y: number };

/** A 1× laptop-sized screen on white, its "text" drawn as dark bars. */
async function screen(bars: Bar[]): Promise<Buffer> {
  const rects = bars
    .map(
      ({ color = "#222", height = 16, width, x, y }) =>
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${color}"/>`,
    )
    .join("");

  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#fff"/>${rects}</svg>`,
    ),
  )
    .png()
    .toBuffer();
}

const ROW = { width: 200, x: 40 };
const VALUE = { width: 40, x: 600 };
const DIVIDER = { color: "#e5e5e5", height: 1, width: 620, x: 40 };

test("two changes far apart are two places, each grown to the whole row its divider spans", async () => {
  const rows = [80, 120, 500, 540].flatMap((y) => [
    { ...ROW, y },
    { ...DIVIDER, y: y + 28 },
  ]);

  const values = [80, 120, 500, 540].map((y) => ({ ...VALUE, y }));
  const before = await screen([...rows, ...values]);

  const changed = values.map((value, index) =>
    index === 0 || index === 3 ? { ...value, width: 60 } : value,
  );

  const after = await screen([...rows, ...changed]);

  const { places } = await compareShots({ after, before, scale: 1 });

  expect(places).toHaveLength(2);

  for (const [index, place] of places.entries()) {
    const y = index === 0 ? 80 : 540;

    expect(place.x).toBeLessThanOrEqual(ROW.x);
    expect(place.x + place.width).toBeGreaterThanOrEqual(VALUE.x + 60);
    expect(place.y).toBeLessThanOrEqual(y);
    expect(place.y + place.height).toBeGreaterThanOrEqual(y + 16);
  }
});

test("rows that only moved down below a taller line are left out", async () => {
  const below = [300, 340, 380].map((y) => ({ ...ROW, y }));
  const before = await screen([{ ...ROW, y: 80 }, ...below]);

  const after = await screen([
    { ...ROW, height: 40, y: 80 },
    ...below.map((bar) => ({ ...bar, y: bar.y + 24 })),
  ]);

  const { places } = await compareShots({ after, before, scale: 1 });

  expect(places).toHaveLength(1);
  expect(places[0]?.y).toBeLessThan(200);
});

test("a row that moved down and also changed is kept", async () => {
  const value = { x: ROW.x + ROW.width + 8 };

  const before = await screen([
    { ...ROW, y: 80 },
    { ...ROW, y: 300 },
    { ...value, width: 8, y: 300 },
  ]);

  const after = await screen([
    { ...ROW, height: 40, y: 80 },
    { ...ROW, y: 324 },
    { ...value, width: 12, y: 324 },
  ]);

  const { places } = await compareShots({ after, before, scale: 1 });

  expect(places.some((place) => place.y > 200)).toBe(true);
});

test("a line added to blank space above a changed row is kept", async () => {
  const before = await screen([{ ...ROW, y: 400 }]);

  const after = await screen([
    { ...ROW, y: 16 },
    { ...ROW, width: 240, y: 400 },
  ]);

  const { places } = await compareShots({ after, before, scale: 1 });

  expect(places.some((place) => place.y < 100)).toBe(true);
});

test("a faint recolor beside a change elsewhere is kept", async () => {
  const before = await screen([
    { ...ROW, color: "#fafafa", y: 80 },
    { ...ROW, y: 400 },
  ]);

  const after = await screen([
    { ...ROW, color: "#f4f4f4", y: 80 },
    { ...ROW, width: 240, y: 400 },
  ]);

  const { places } = await compareShots({ after, before, scale: 1 });

  expect(places.some((place) => place.y < 200)).toBe(true);
});

test("a device screenshot's clock is not a change, and what the app changed still is", async () => {
  const clock = { height: 16, x: 40, y: 8 };

  const before = await screen([
    { ...clock, width: 40 },
    { ...ROW, y: 400 },
  ]);

  const later = await screen([
    { ...clock, width: 48 },
    { ...ROW, y: 400 },
  ]);

  const changed = await screen([
    { ...clock, width: 48 },
    { ...ROW, width: 240, y: 400 },
  ]);

  const same = await compareShots({ after: later, before, deviceScreenshot: true, scale: 1 });

  const { places } = await compareShots({
    after: changed,
    before,
    deviceScreenshot: true,
    scale: 1,
  });

  expect(same.box).toBeUndefined();
  expect(places).toHaveLength(1);
  expect(places[0]?.y).toBeGreaterThan(300);
});
