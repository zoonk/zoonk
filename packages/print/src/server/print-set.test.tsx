import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { readDrawnBoxes } from "../_test-utils/read-drawn-boxes";
import { AnswerSheet } from "../documents/answer-sheet";
import { ReportCard } from "../documents/report-card";
import { Worksheet } from "../documents/worksheet";
import { PAPERS, type Paper } from "../paper";
import { drawSheet } from "../samples/sheet-shapes";
import { markDecoration } from "./mark-decoration";
import { readPageContent } from "./pdf-streams";
import { type PrintItem, printSet } from "./print-set";

const SCHOOL = { name: "Escola Pedra do Ipê Azul" };
const BUBBLE_WIDTH = 5;
const CORNER_WIDTH = 8;
/** A camera that expects a bubble 0.2 mm away still reads the right one. */
const TOLERANCE_MM = 0.2;

function reportCard(student: string): PrintItem {
  return {
    content: (
      <ReportCard
        columns={[{ label: "Disciplina" }, { isResult: true, label: "Média" }]}
        comments={[]}
        details={["6º ano"]}
        facts={[{ label: "Presença", value: "97%" }]}
        id={student}
        lang="pt-BR"
        paper="a4"
        rows={[{ label: "Matemática", values: ["8,0"] }]}
        school={SCHOOL}
        signatures={["Responsável"]}
        skillColumns={[]}
        skillKey={[]}
        skills={[]}
        student={student}
      />
    ),
    id: student,
  };
}

function Unreadable(): never {
  throw new Error("Marks are missing.");
}

async function print(items: PrintItem[], sides?: 1 | 2) {
  const { missing, pdf } = await printSet({ items, lang: "pt-BR", sides, title: "Boletins" });

  if (!pdf) {
    throw new Error("Nothing was printed.");
  }

  return { missing, pdf: await PDFDocument.load(pdf, { updateMetadata: false }) };
}

function readTags(pdf: PDFDocument) {
  return pdf.context.enumerateIndirectObjects().flatMap(([, tag]) => {
    if (!(tag instanceof PDFDict) || !tag.has(PDFName.of("S"))) {
      return [];
    }

    const alt = tag.get(PDFName.of("Alt"));

    return [
      {
        alt: alt instanceof PDFString || alt instanceof PDFHexString ? alt.decodeText() : null,
        name: tag.get(PDFName.of("S"))?.toString(),
      },
    ];
  });
}

/** Where a shape of this width was drawn that sits closest to where it should be. */
function distanceToDrawn({
  boxes,
  width,
  x,
  y,
}: {
  boxes: ReturnType<typeof readDrawnBoxes>;
  width: number;
  x: number;
  y: number;
}) {
  return Math.min(
    ...boxes.map((box) =>
      Math.max(
        Math.abs(box.x - x),
        Math.abs(box.y - y),
        Math.abs(box.width - width),
        Math.abs(box.height - width),
      ),
    ),
  );
}

describe("a printed set", () => {
  it("prints everyone else and names the student whose card fails", async () => {
    const { missing, pdf } = await print([
      reportCard("Ana"),
      { content: <Unreadable />, id: "Bento" },
      reportCard("Célia"),
    ]);

    expect(missing.map(({ id }) => id)).toStrictEqual(["Bento"]);
    expect(pdf.getPageCount()).toBe(2);
  });

  it("never puts two students on one sheet when it prints on both sides", async () => {
    const { pdf } = await print([reportCard("Ana"), reportCard("Bento")], 2);
    const drawn = pdf.getPages().map((page) => readPageContent({ page, pdf }).length > 0);

    expect(drawn).toStrictEqual([true, false, true]);
  });

  it("prints a name in any script with our own fonts, since the server has none", async () => {
    const { pdf } = await print(
      ["محمد", "สมชาย", "אורי", "김하늘"].map((name) => reportCard(name)),
    );

    const fonts = pdf.context.enumerateIndirectObjects().flatMap(([, font]) => {
      const name = font instanceof PDFDict ? font.get(PDFName.of("FontName")) : undefined;
      return name ? [name.toString().replace(/^.*\+/u, "")] : [];
    });

    expect(fonts.filter((name) => !/^(?:Geist|Noto)/u.test(name))).toStrictEqual([]);

    expect(fonts).toStrictEqual(
      expect.arrayContaining([
        expect.stringContaining("Arabic"),
        expect.stringContaining("Thai"),
        expect.stringContaining("Hebrew"),
      ]),
    );
  });

  it("tells a screen reader everything on the page, formulas in words", async () => {
    const { pdf } = await print([
      reportCard("Ana"),
      {
        content: (
          <Worksheet
            details={[]}
            fields={["Nome"]}
            id="folha"
            lang="pt-BR"
            paper="a4"
            questions={[{ lines: 2, text: String.raw`Quanto é $\frac{3}{4}$ de 8?` }]}
            school={SCHOOL}
            speakMath={() => "três quartos"}
            title="Frações"
          />
        ),
        id: "folha",
      },
    ]);

    const tags = readTags(pdf);

    const unmarked = pdf
      .getPages()
      .map((page) => readPageContent({ page, pdf }))
      .filter((content) => markDecoration(content) !== content);

    expect(unmarked).toStrictEqual([]);
    expect(pdf.catalog.has(PDFName.of("Metadata"))).toBe(true);
    expect(tags.map(({ alt }) => alt)).toContain("três quartos");

    expect(tags.map(({ name }) => name)).toStrictEqual(
      expect.arrayContaining(["/H1", "/TH", "/TD", "/LBody"]),
    );
  });

  it.each(Object.keys(PAPERS) as Paper[])(
    "draws an answer sheet's marks where the camera looks for them, on %s",
    async (paper) => {
      const { bubbles, corners, drawing, words } = drawSheet(paper);

      const { pdf } = await print([
        {
          content: (
            <AnswerSheet
              alt="Respostas"
              details={[]}
              drawing={drawing}
              id="sheet"
              lang="pt-BR"
              paper={paper}
              school={SCHOOL}
              student="Ana"
              words={words}
            />
          ),
          id: "sheet",
        },
      ]);

      const boxes = readDrawnBoxes({ index: 0, pdf });

      const misses = [
        ...corners.map(({ x, y }) => distanceToDrawn({ boxes, width: CORNER_WIDTH, x, y })),
        ...bubbles.map(({ x, y }) =>
          distanceToDrawn({
            boxes,
            width: BUBBLE_WIDTH,
            x: x - BUBBLE_WIDTH / 2,
            y: y - BUBBLE_WIDTH / 2,
          }),
        ),
      ];

      expect(Math.max(...misses)).toBeLessThan(TOLERANCE_MM);
    },
  );
});
