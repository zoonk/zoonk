import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { testScene } from "../_test-utils/image-mocks";
import { DiagramFlawError } from "./diagram-shapes";
import { renderMap } from "./render-map";

const HIGHLIGHT = "#fbc843";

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
      plan: "",
      rivers: false,
      routes: [],
      ...map,
    },
    scene: testScene({ kind: "map" }),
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

  it("says which code it has no place for, so the next drawing can name another", async () => {
    const drawing = render({
      areas: [{ codes: ["PE", "XQ"], color: null }],
      view: { east: -65, north: 2, south: -20, west: -83 },
    });

    await expect(drawing).rejects.toThrow(DiagramFlawError);
    await expect(drawing).rejects.toThrow("XQ");
  });
});
