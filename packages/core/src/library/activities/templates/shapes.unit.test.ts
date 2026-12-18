import { describe, expect, it } from "vitest";
import { spectralColor } from "./_utils/spectral-color";
import { drawShapes } from "./shapes";

describe(spectralColor, () => {
  it("draws hydrogen's lines in the colors a learner sees through a spectroscope", () => {
    expect(spectralColor(656)).toBe("rgb(255 0 0)");
    expect(spectralColor(486)).toBe("rgb(0 239 255)");
    expect(spectralColor(434)).toMatch(/^rgb\(\d+ 0 255\)$/u);
  });

  it("colors a drawn line by its wavelength", () => {
    const drawn = drawShapes(
      {
        alt: "A hydrogen line",
        items: [{ kind: "line", wavelength: 656, x: "200", x2: "200", y: "20", y2: "60" }],
      },
      {},
    );

    expect(drawn?.[0]?.color).toBe("rgb(255 0 0)");
  });
});
