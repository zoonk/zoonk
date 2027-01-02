type PdfText = { size?: number; text: string; x: number; y: number };

const PAGE_HEIGHT = 842;
const OCTAL = 8;
const TEXT_SIZE = 9;
/** After the catalog, the pages and the font. */
const FIRST_PAGE = 4;

/** Windows-1252 as a PDF string, so an accent needs no font of its own. */
function toPdfString(text: string): string {
  return Array.from(
    text,
    (letter) => `\\${(letter.codePointAt(0) ?? 0).toString(OCTAL).padStart(3, "0")}`,
  ).join("");
}

/** Each text where it's put and no line drawn, which is how a school system prints a report. */
export function writePdf(pages: PdfText[][]): Uint8Array {
  const kids = pages.map((_, index) => `${index * 2 + FIRST_PAGE} 0 R`).join(" ");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...pages.flatMap((texts, index) => {
      const stream = texts
        .map(
          ({ size = TEXT_SIZE, text, x, y }) =>
            `BT /F1 ${size} Tf ${x} ${PAGE_HEIGHT - y} Td (${toPdfString(text)}) Tj ET`,
        )
        .join("\n");

      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${index * 2 + FIRST_PAGE + 1} 0 R >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ];
    }),
  ];

  const parts = objects.map((body, index) => `${index + 1} 0 obj\n${body}\nendobj\n`);
  const head = "%PDF-1.4\n";

  const offsets = parts.map(
    (_, index) => head.length + parts.slice(0, index).reduce((sum, part) => sum + part.length, 0),
  );

  const body = parts.join("");
  const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");

  return Buffer.from(
    `${head}${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${head.length + body.length}\n%%EOF`,
    "latin1",
  );
}
