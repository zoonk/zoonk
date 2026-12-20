import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { testDiagram, testScene } from "../_test-utils/image-mocks";
import { DiagramFlawError } from "./diagram-shapes";
import { renderDiagram } from "./render-diagram";

type Labels = ReturnType<typeof testDiagram>["labels"];

function label(text: string, overrides?: Partial<Labels[number]>): Labels[number] {
  return {
    align: "center",
    color: "dark",
    pointTo: null,
    size: "medium",
    style: "plain",
    text,
    weight: "bold",
    x: 768,
    y: 200,
    ...overrides,
  };
}

const LONG_LINE = "We will take your dog on a walk whenever you are away from home.";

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

/** How much of the top band is ink, so a lighter weight of the same text reads as less. */
async function inkShare(overrides: Partial<Labels[number]>): Promise<number> {
  const text = "Walks tailored to your dog.";
  const image = await render({ asked: [text], labels: [label(text, overrides)] });

  const { channels } = await sharp(image)
    .extract({ height: 360, left: 0, top: 0, width: 1536 })
    .greyscale()
    .stats();

  return 1 - (channels[0]?.mean ?? 0) / 255;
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
    { asked: ["x-y"], flaw: 'leave out "x-y"', labels: [label("xy")] },
    {
      asked: ["1"],
      flaw: "outside the canvas",
      labels: [label("1", { pointTo: { x: -300, y: 200 } })],
    },
    {
      asked: ["Horizontal component", "Vertical component"],
      flaw: "cover each other",
      labels: [label("Horizontal component", { x: 524 }), label("Vertical component", { x: 1013 })],
    },
    {
      asked: ["Start", "Finish"],
      flaw: "cover each other",
      labels: [label("Start"), label("Finish")],
    },
    {
      asked: [LONG_LINE],
      flaw: "doesn't fit across the picture",
      labels: [label(LONG_LINE, { align: "left", x: 200 })],
    },
  ])("refuses labels that $flaw", async ({ asked, flaw, labels }) => {
    await expect(render({ asked, labels })).rejects.toThrow(flaw);
  });

  it("sets a page's body text lighter than its headings, as the scene asks", async () => {
    const [bold, regular] = await Promise.all([
      inkShare({ weight: "bold" }),
      inkShare({ weight: "regular" }),
    ]);

    expect(regular).toBeLessThan(bold * 0.85);
  });

  it.each([
    { name: "a narrow box", width: 195 },
    { name: "a darker box nested in a pale one", width: 330 },
  ])("refuses a name that runs past $name", async ({ width }) => {
    const nested = `<rect x="60" y="200" width="${String(width + 80)}" height="400" rx="20" fill="#e4e6fd"/>`;
    const box = `<rect x="100" y="400" width="${String(width)}" height="120" rx="20" fill="#8b93f8"/>`;
    const text = "FilterChainProxy";

    await expect(
      render({
        asked: [text],
        labels: [label(text, { size: "small", x: 100 + width / 2, y: 460 })],
        shapes: nested + box,
      }),
    ).rejects.toThrow("leaves it");
  });

  it.each(["#e0ecfd", "#f7f5ef"])(
    "refuses a name that runs off a pale %s box onto the white canvas",
    async (fill) => {
      const text = "Bean springSecurityFilterChain";

      await expect(
        render({
          asked: [text],
          labels: [label(text, { x: 600, y: 500 })],
          shapes: `<rect x="460" y="420" width="280" height="160" rx="20" fill="${fill}"/>`,
        }),
      ).rejects.toThrow("leaves it");
    },
  );

  it("keeps a name whose short lines sit where a round shape narrows", async () => {
    await expect(
      render({
        asked: ["Bean springSecurityFilterChain"],
        labels: [label("Bean\nspringSecurity\nFilterChain", { size: "small", x: 600, y: 500 })],
        shapes: `<ellipse cx="600" cy="500" rx="200" ry="115" fill="#e4e6fd"/>`,
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it("refuses a name written across an arrow", async () => {
    const box = `<rect x="400" y="400" width="600" height="160" rx="20" fill="#e4e6fd"/>`;
    const arrow = `<line x1="300" y1="480" x2="1100" y2="480" stroke="#64748b" stroke-width="7"/>`;

    await expect(
      render({
        asked: ["Cadeia A"],
        labels: [label("Cadeia A", { x: 700, y: 480 })],
        shapes: box + arrow,
      }),
    ).rejects.toThrow("across a line");
  });

  it("keeps a graph's numbers written over its grid", async () => {
    const grid = [300, 500, 700, 900, 1100]
      .map(
        (x) =>
          `<line x1="${String(x)}" y1="100" x2="${String(x)}" y2="900" stroke="#CBD5E1" stroke-width="4"/>`,
      )
      .join("");

    await expect(
      render({
        asked: ["-2", "3"],
        labels: [label("-2", { x: 500, y: 560 }), label("3", { x: 900, y: 560 })],
        shapes: grid,
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it("keeps a name that fits its box, and one beside a box on the white canvas", async () => {
    const box = `<rect x="100" y="380" width="560" height="200" rx="20" fill="#e4e6fd"/><rect x="900" y="380" width="200" height="200" rx="20" fill="#8b93f8"/>`;
    const names = ["Contêiner\nServlet", "seleciona no\nmáximo uma"];

    await expect(
      render({
        asked: ["Contêiner Servlet", "seleciona no máximo uma"],
        labels: [
          label(names[0] ?? "", { x: 380, y: 480 }),
          label(names[1] ?? "", { x: 1000, y: 760 }),
        ],
        shapes: box,
      }),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it("starts left-aligned lines at the same margin, whatever their length", async () => {
    const lines = ["Pet Care", "Walks tailored to your dog."];

    const image = await render({
      asked: lines,
      labels: lines.map((text, index) =>
        label(text, { align: "left", x: 200, y: 300 + index * 200 }),
      ),
      shapes: `<circle cx="1400" cy="900" r="20" fill="#8b93f8"/>`,
    });

    const [short = 0, long = 0] = await Promise.all(
      lines.map(async (_, index) => {
        const band = await sharp(image)
          .extract({ height: 120, left: 0, top: 240 + index * 200, width: 1536 })
          .toBuffer();

        const { info } = await sharp(band)
          .trim({ background: "#ffffff" })
          .toBuffer({ resolveWithObject: true });

        return Math.abs(info.trimOffsetLeft ?? 0);
      }),
    );

    expect(Math.abs(short - 200)).toBeLessThan(8);
    expect(Math.abs(long - short)).toBeLessThan(8);
  });

  it("draws a numbered label's pointer and a clipped shape as they were calculated", async () => {
    const clipped = `<defs><clipPath id="left"><rect x="0" y="0" width="768" height="1024"/></clipPath></defs><circle cx="768" cy="700" r="200" fill="#8b93f8" clip-path="url('#left')"/>`;
    const numbered = label("1", { pointTo: { x: 700, y: 700 }, style: "plain", y: 120 });

    const { data, info } = await sharp(
      await render({ asked: ["1"], labels: [numbered], shapes: clipped }),
    )
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const isInk = (x: number, y: number) =>
      (data[(y * info.width + x) * info.channels] ?? 255) < 200;

    expect([isInk(700, 700), isInk(734, 410), isInk(850, 700)]).toStrictEqual([true, true, false]);
  });

  it.each([
    { name: "an image", shapes: '<image href="https://example.com/a.png" width="9" height="9"/>' },
    { name: "a script", shapes: "<script>fetch('/')</script>" },
    { name: "text of its own", shapes: '<text x="9" y="9">Answer</text>' },
    { name: "an attribute we don't know", shapes: '<circle r="9" style="fill:red"/>' },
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
