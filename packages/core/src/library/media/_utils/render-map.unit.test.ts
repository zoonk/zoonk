import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { testScene } from "../_test-utils/image-mocks";
import { DiagramFlawError } from "./diagram-shapes";
import { renderMap } from "./render-map";

const HIGHLIGHT = "#fbc843";

const INK = "#334155";

const RIVER = "#5b9fd0";

/** How far down the map the peninsula ends. */
const SOUTH_OF_KOREA = 0.6;

function render(map: Partial<LessonMap> & Pick<LessonMap, "view">) {
  return renderMap({
    canvas: "landscape",
    language: "en",
    map: {
      areas: [],
      everyCountry: false,
      inset: null,
      labels: [],
      marks: [],
      rivers: false,
      routes: [],
      ...map,
    },
    scene: testScene({
      kind: "map",
      labels: (map.labels ?? []).map(({ text }) => ({ target: "on its place", text })),
    }),
  });
}

/** The colors in the middle of the picture, where the middle of the view is, and in its corners. */
async function readColors(image: Uint8Array) {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const at = (x: number, y: number) => {
    const start = (y * info.width + x) * info.channels;
    return `#${data.subarray(start, start + 3).toString("hex")}`;
  };

  const [right, bottom] = [info.width - 4, info.height - 4];

  return {
    corners: [at(4, 4), at(right, 4), at(4, bottom), at(right, bottom)],
    middle: at(info.width / 2, info.height / 2),
  };
}

async function countColor({ color, image }: { color: string; image: Uint8Array }) {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return Array.from(
    { length: info.width * info.height },
    (_, index) => index * info.channels,
  ).filter((start) => `#${data.subarray(start, start + 3).toString("hex")}` === color).length;
}

describe(renderMap, () => {
  it.each([
    { code: "LV", place: "inland Latvia", view: { east: 27, north: 57.6, south: 56, west: 23.8 } },
    { code: "UA", place: "Crimea", view: { east: 37.3, north: 47.3, south: 43.3, west: 31.3 } },
    { code: "US-AK", place: "Alaska", view: { east: -132, north: 74, south: 56, west: 192 } },
    { code: "RU", place: "Chukotka", view: { east: -172, north: 72, south: 62, west: 172 } },
    {
      code: "PF",
      place: "Tahiti",
      view: { east: -149.1, north: -17.4, south: -17.9, west: -149.8 },
    },
  ])("colors $code over $place and leaves the rest alone", async ({ code, view }) => {
    const image = await render({ areas: [{ codes: [code], color: "highlight" }], view });
    const { corners, middle } = await readColors(image);

    expect(middle).toBe(HIGHLIGHT);
    expect(corners.some((color) => color !== HIGHLIGHT)).toBe(true);
  });

  it("keeps an island's name off the country beside it, which has more room", async () => {
    const image = await render({
      labels: [
        {
          inInset: false,
          place: { kind: "surface", latitude: 32.6, longitude: 130.8 },
          text: "九州",
        },
      ],
      view: { east: 148, north: 47, south: 28, west: 127 },
    });

    const { data, info } = await sharp(image)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const written = Array.from({ length: info.width * info.height }, (_, index) => index).filter(
      (index) => data.subarray(index * 3, index * 3 + 3).toString("hex") === INK.slice(1),
    );

    const top = Math.min(...written.map((index) => Math.floor(index / info.width)));

    // The island's own latitude is lower on the map than any of the peninsula's.
    expect(top).toBeGreaterThan(info.height * SOUTH_OF_KOREA);
  });

  it("takes a ship around a state, never across it", async () => {
    const image = await render({
      areas: [{ codes: ["US-FL"], color: "highlight" }],
      routes: [
        {
          arrow: true,
          bySea: true,
          dashed: false,
          inInset: false,
          points: [
            { latitude: 27.8, longitude: -82.6 },
            { latitude: 25.8, longitude: -80 },
          ],
        },
      ],
      view: { east: -77.8, north: 30.3, south: 23.3, west: -84.8 },
    });

    await expect(readColors(image)).resolves.toMatchObject({ middle: HIGHLIGHT });
  });

  it.each([
    {
      name: "across land between two seas",
      points: [
        { latitude: 45, longitude: -1.8 },
        { latitude: 42.8, longitude: 3.8 },
      ],
    },
    {
      name: "with no water on it",
      points: [
        { latitude: 46, longitude: 1 },
        { latitude: 44.5, longitude: 3 },
      ],
    },
  ])("refuses a ship's way $name", async ({ points }) => {
    const image = render({
      routes: [{ arrow: true, bySea: true, dashed: false, inInset: false, points }],
      view: { east: 5, north: 46.5, south: 41.5, west: -3 },
    });

    await expect(image).rejects.toThrow(DiagramFlawError);
  });

  it.each([
    {
      name: "across a lake",
      points: [
        { latitude: 43.04, longitude: -87.9 },
        { latitude: 43.23, longitude: -86.25 },
      ],
      rivers: false,
      view: { east: -84, north: 46.5, south: 41, west: -90 },
    },
    {
      name: "along a river",
      points: [
        { latitude: 24.09, longitude: 32.9 },
        { latitude: 30.04, longitude: 31.24 },
      ],
      rivers: true,
      view: { east: 37, north: 32, south: 22, west: 28 },
    },
  ])("takes a boat $name", async ({ points, rivers, view }) => {
    const image = render({
      rivers,
      routes: [{ arrow: true, bySea: true, dashed: false, inInset: false, points }],
      view,
    });

    await expect(image).resolves.toBeInstanceOf(Uint8Array);
  });

  it("keeps a city's name off the river it stands on", async () => {
    const belgrade = { latitude: 44.79, longitude: 20.45 };
    const danube = { rivers: true, view: { east: 31, north: 50, south: 41, west: 14 } };

    const marked = await render({
      ...danube,
      marks: [{ ...belgrade, inInset: false, mark: "dot" }],
    });

    const named = await render({
      ...danube,
      labels: [
        { inInset: false, place: { ...belgrade, kind: "point", mark: "dot" }, text: "Belgrade" },
      ],
    });

    const [seen, whole] = await Promise.all(
      [named, marked].map((image) => countColor({ color: RIVER, image })),
    );

    expect(seen).toBe(whole);
  });

  it("draws what a picture wider than its view shows beside it", async () => {
    const image = await render({
      areas: [{ codes: ["DE"], color: "highlight" }],
      view: { east: 25, north: 60, south: 52, west: 24 },
    });

    const { corners } = await readColors(image);

    expect(corners).toContain(HIGHLIGHT);
  });

  it.each([
    {
      flaw: "color on GF",
      map: { areas: [{ codes: ["GF"], color: "highlight" as const }] },
      view: { east: -49, north: 8, south: 0, west: -61 },
    },
    {
      flaw: "color on VA",
      map: { areas: [{ codes: ["VA"], color: "highlight" as const }] },
      view: { east: 30, north: 56, south: 36, west: -5 },
    },
    {
      flaw: "too short",
      map: {
        routes: [
          {
            arrow: true,
            bySea: false,
            dashed: false,
            inInset: false,
            points: [
              { latitude: 51.13, longitude: 1.32 },
              { latitude: 50.96, longitude: 1.85 },
            ],
          },
        ],
      },
      view: { east: 30, north: 65, south: 35, west: -15 },
    },
  ])("asks for another map when nobody could see its $flaw", async ({ flaw, map, view }) => {
    await expect(render({ ...map, view })).rejects.toThrow(flaw);
  });

  it("says which code it has no place for, so the next drawing can name another", async () => {
    const drawing = render({
      labels: [{ inInset: false, place: { codes: ["PE", "XQ"], kind: "area" }, text: "Peru" }],
      view: { east: -65, north: 2, south: -20, west: -83 },
    });

    await expect(drawing).rejects.toThrow(DiagramFlawError);
    await expect(drawing).rejects.toThrow("XQ");
  });
});
