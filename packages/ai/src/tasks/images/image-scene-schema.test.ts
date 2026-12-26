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
  it("keeps every text the plan asks for, however long, so the picture can match its alt", () => {
    const poster = [
      "Bolo de estreia",
      "Faça seu primeiro bolo",
      "Encontro para quem nunca cozinhou",
      "Sábado, às 15h",
      "Espaço Girassol",
      "Inscrições na recepção",
      "Aprenda a tricotar a primeira roupinha do seu bebê",
    ];

    const scene = normalizeImageScene({
      ...discountScene,
      labels: [
        ...poster.map((text) => ({ target: " on the poster ", text: ` ${text} ` })),
        { target: "on the poster", text: "  " },
      ],
    });

    expect(scene.labels.map((label) => label.text)).toStrictEqual(poster);
    expect(scene.labels[0]?.target).toBe("on the poster");
  });

  it("keeps at most two supporting objects and twelve labels", () => {
    const scene = normalizeImageScene({
      ...discountScene,
      labels: Array.from({ length: 14 }, (_, index) => ({
        target: "next to its mark",
        text: `P${String(index)}`,
      })),
    });

    expect(scene.supportingObjects).toStrictEqual(["a -25% badge", "a receipt"]);
    expect(scene.labels).toHaveLength(12);
  });

  it("gives a scene asked for no labels an empty list", () => {
    const { labels: _labels, ...unlabeled } = discountScene;

    expect(normalizeImageScene(unlabeled).labels).toStrictEqual([]);
  });

  it("treats blank fields as missing and drops trailing periods", () => {
    const scene = normalizeImageScene(discountScene);

    expect(scene).toMatchObject({
      focalObject: "Two price tags",
      motion: null,
      relation: "the old tag turns into the new tag",
    });
  });
});

describe(describeImageScene, () => {
  it("says when an image has no text", () => {
    const scene = normalizeImageScene({ ...discountScene, labels: [] });

    expect(describeImageScene(scene)).toMatch(/No text\.$/u);
  });

  it("draws a thing the same way however the plan names it, and keeps every square in its place", () => {
    const square = { isMarked: false, text: null, thing: null };

    const scene = normalizeImageScene(
      {
        ...discountScene,
        board: {
          arrow: null,
          rows: [
            [{ ...square, thing: "parede" }, square, { ...square, thing: "blue robot" }],
            [square],
          ],
        },
        kind: "board",
      },
      [
        { look: "brick wall", name: "parede" },
        { look: "blue robot", name: "robô" },
      ],
    );

    expect(scene.board?.rows).toStrictEqual([
      [{ ...square, thing: "brick wall" }, square, { ...square, thing: "blue robot" }],
      [square, square, square],
    ]);
  });
});
