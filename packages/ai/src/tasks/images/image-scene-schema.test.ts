import { describe, expect, it } from "vitest";
import { type ImageScene, describeImageScene, normalizeImageScene } from "./image-scene-schema";

const discountScene: ImageScene = {
  focalObject: " Two price tags. ",
  labels: [
    { target: "on the old tag", text: "antes R$ 80" },
    { target: "on the new tag", text: "você paga R$ 60" },
  ],
  layout: "sequence",
  motion: "  ",
  relation: "the old tag turns into the new tag.",
  supportingObjects: ["a -25% badge", "", "a receipt", "a wallet"],
};

describe(normalizeImageScene, () => {
  it("keeps at most two supporting objects and six labels of up to four words", () => {
    const scene = normalizeImageScene({
      scene: {
        ...discountScene,
        labels: [
          ...discountScene.labels,
          { target: "on the badge", text: "-25%" },
          { target: "next to the shelf", text: "this label is too long" },
          { target: "next to the receipt", text: "total" },
          { target: "on the wallet", text: "carteira" },
          { target: "next to the bag", text: "sacola" },
          { target: "next to the door", text: "saída" },
        ],
      },
      textAllowed: true,
    });

    expect(scene.supportingObjects).toStrictEqual(["a -25% badge", "a receipt"]);

    expect(scene.labels.map((label) => label.text)).toStrictEqual([
      "antes R$ 80",
      "você paga R$ 60",
      "-25%",
      "total",
      "carteira",
      "sacola",
    ]);
  });

  it("removes every label where text isn't allowed", () => {
    expect(normalizeImageScene({ scene: discountScene, textAllowed: false }).labels).toStrictEqual(
      [],
    );
  });

  it("treats blank fields as missing and drops trailing periods", () => {
    const scene = normalizeImageScene({ scene: discountScene, textAllowed: true });

    expect(scene).toMatchObject({
      focalObject: "Two price tags",
      motion: null,
      relation: "the old tag turns into the new tag",
    });
  });
});

describe(describeImageScene, () => {
  it("says when an image has no text", () => {
    const scene = normalizeImageScene({ scene: discountScene, textAllowed: false });

    expect(describeImageScene(scene)).toMatch(/No text\.$/u);
  });
});
