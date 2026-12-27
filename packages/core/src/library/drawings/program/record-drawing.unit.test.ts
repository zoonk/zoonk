import { afterEach, describe, expect, it, vi } from "vitest";
import { recordDrawing } from "./record-drawing";

function programThatDraws(picture: string): string {
  return `tool({ draw: () => ${picture}, start: {} });`;
}

describe(recordDrawing, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives a program that never ends back as a problem", async () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (now += 1000));

    await expect(recordDrawing("while (true) {}")).resolves.toMatchObject({
      pictures: [],
      problems: ["it took more than 6 seconds"],
    });
  });

  it("says which of the program's lines failed", async () => {
    const drawing = await recordDrawing("const broken = null;\nbroken.color;");

    expect(drawing.pictures).toStrictEqual([]);
    expect(drawing.problems).toStrictEqual([expect.stringContaining("in: broken.color;")]);
  });

  it.each([
    ["a script", "<script>alert(1)</script>", "<script>"],
    ["a handler", '<svg onload="alert(1)" />', "onload"],
    ["a link", '<image href="https://example.com/a.png" />', "href"],
    ["a style that loads", '<p style={{ background: "url(//example.com/a.png)" }}>a</p>', "style"],
    [
      "an escaped url",
      String.raw`<p style={{ background: "u\\72l(//example.com)" }}>a</p>`,
      "style",
    ],
    ["markup it forged", 'new Markup("<iframe></iframe>")', "<iframe>"],
    ["markup left open for the next picture", 'new Markup("<svg><title>")', "closed"],
  ])("refuses %s and keeps no picture", async (_, picture, said) => {
    const drawing = await recordDrawing(programThatDraws(picture));

    expect(drawing.pictures).toStrictEqual([]);
    expect(drawing.places).toStrictEqual({});
    expect(drawing.problems).toStrictEqual([expect.stringContaining(said)]);
  });

  it("keeps a drawing of allowed markup", async () => {
    const drawing = await recordDrawing(
      programThatDraws('<svg viewBox="0 0 9 9"><circle className="fill-viz-accent" r={2} /></svg>'),
    );

    expect(drawing.problems).toStrictEqual([]);

    expect(drawing.pictures).toStrictEqual([
      '<svg viewBox="0 0 9 9"><circle class="fill-viz-accent" r="2"></circle></svg>',
    ]);
  });
});
