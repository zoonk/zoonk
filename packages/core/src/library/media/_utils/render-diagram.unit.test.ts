import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { testDiagram, testScene } from "../_test-utils/image-mocks";
import { DiagramFlawError } from "./diagram-shapes";
import { renderDiagram } from "./render-diagram";

type Labels = ReturnType<typeof testDiagram>["labels"];

function label(text: string, overrides?: Partial<Labels[number]>): Labels[number] {
  return {
    color: "dark",
    pointTo: null,
    size: 52,
    style: "plain",
    text,
    x: 768,
    y: 200,
    ...overrides,
  };
}

function render({ asked, labels, shapes }: { asked: string[]; labels: Labels; shapes?: string }) {
  return renderDiagram({
    canvas: "landscape",
    diagram: testDiagram({ labels, ...(shapes && { shapes }) }),
    language: "en",
    scene: testScene({
      kind: "diagram",
      labels: asked.map((text) => ({ target: "beside its mark", text })),
    }),
  });
}

/** A character no bundled font has is drawn as a box, always the same size. */
async function inkSize(text: string): Promise<string> {
  const image = await render({ asked: [text], labels: [label(text)] });

  const band = await sharp(image).extract({ height: 360, left: 0, top: 0, width: 1536 }).toBuffer();

  const { info } = await sharp(band)
    .trim({ background: "#ffffff" })
    .toBuffer({ resolveWithObject: true });

  return `${String(info.width)}x${String(info.height)}`;
}

describe(renderDiagram, () => {
  it.each(["⟨", "√", "≤", "θ", "ż", "駅", "역"])(
    "writes %s instead of an empty box",
    async (text) => {
      const box = await inkSize("\uE123");

      await expect(inkSize(text)).resolves.not.toBe(box);
    },
  );

  it("keeps every label the scene asks for, on as many lines as it needs, and lets an axis add its numbers", async () => {
    const labels = [
      label("Qualitäts-\nsicherung", { x: 300 }),
      label("Delegating\nFilterProxy", { x: 1000 }),
      label("3", { y: 600 }),
    ];

    await expect(
      render({ asked: ["Qualitätssicherung", "DelegatingFilterProxy"], labels }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it.each([
    { asked: ["X", "Y"], flaw: 'leave out "Y"', labels: [label("X")] },
    { asked: ["X"], flaw: 'add "nucleus"', labels: [label("X"), label("nucleus", { y: 600 })] },
    {
      asked: ["1", "2"],
      flaw: 'add "3"',
      labels: [label("1"), label("2", { x: 300 }), label("3", { y: 600 })],
    },
    { asked: [], flaw: 'add "7"', labels: [label("7")] },
    {
      asked: ["Start", "Finish"],
      flaw: "cover each other",
      labels: [label("Start"), label("Finish")],
    },
  ])("refuses labels that $flaw", async ({ asked, flaw, labels }) => {
    await expect(render({ asked, labels })).rejects.toThrow(flaw);
  });

  it.each([
    { name: "an image", shapes: '<image href="https://example.com/a.png" width="9" height="9"/>' },
    { name: "a script", shapes: "<script>fetch('/')</script>" },
    { name: "text of its own", shapes: '<text x="9" y="9">Answer</text>' },
    { name: "nothing", shapes: "" },
  ])("refuses a drawing that holds $name", async ({ shapes }) => {
    await expect(
      renderDiagram({
        canvas: "landscape",
        diagram: testDiagram({ labels: [], shapes }),
        language: "en",
        scene: testScene({ kind: "diagram" }),
      }),
    ).rejects.toThrow(DiagramFlawError);
  });
});
