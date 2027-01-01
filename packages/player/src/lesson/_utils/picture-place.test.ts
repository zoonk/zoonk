import { describe, expect, it } from "vitest";
import { WHOLE_PICTURE, cropToRatio, placeInFrame, placePicture, placeRing } from "./picture-place";

describe(placePicture, () => {
  it("fills the box with the part the screen shows", () => {
    expect(placePicture({ height: 0.5, width: 0.25, x: 0.5, y: 0.5 })).toStrictEqual({
      height: "200%",
      left: "-200%",
      top: "-100%",
      width: "400%",
    });
  });
});

describe(placeInFrame, () => {
  it("rings the same button whatever part of the picture shows", () => {
    const area = { height: 0.1, width: 0.1, x: 0.6, y: 0.6 };

    expect(placeInFrame({ area, frame: WHOLE_PICTURE })).toStrictEqual({
      height: "10%",
      left: "60%",
      top: "60%",
      width: "10%",
    });

    expect(
      placeInFrame({ area, frame: { height: 0.5, width: 0.5, x: 0.5, y: 0.5 } }),
    ).toStrictEqual({ height: "20%", left: "20%", top: "20%", width: "20%" });
  });
});

describe(placeRing, () => {
  it("stays on the middle of what it's around, however small that is", () => {
    const area = { height: 0.02, width: 0.04, x: 0.6, y: 0.7 };

    expect(placeRing({ area, frame: { height: 0.5, width: 1, x: 0, y: 0.5 } })).toStrictEqual({
      height: "max(4%, 2.25rem)",
      left: "62%",
      top: "42%",
      translate: "-50% -50%",
      width: "max(4%, 2.25rem)",
    });
  });
});

describe(cropToRatio, () => {
  it("keeps a tall part's top and a wide part's middle", () => {
    const size = { height: 2000, width: 1000 };

    expect(
      cropToRatio({ frame: { height: 0.5, width: 1, x: 0, y: 0.25 }, ratio: 2, size }),
    ).toStrictEqual({ height: 0.25, width: 1, x: 0, y: 0.25 });

    expect(
      cropToRatio({ frame: { height: 0.125, width: 1, x: 0, y: 0 }, ratio: 2, size }),
    ).toStrictEqual({ height: 0.125, width: 0.5, x: 0.25, y: 0 });
  });
});
