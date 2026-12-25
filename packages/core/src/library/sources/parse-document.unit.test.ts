import { readFile } from "node:fs/promises";
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { hashDocument, isCutText, parseDocument } from "./parse-document";
import { PAGE_BREAK } from "./source-contract";
import {
  DOCX_CONTENT_TYPE,
  MAX_SOURCE_UPLOAD_BYTES,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
} from "./source-limits";

function readFixture(name: string) {
  return readFile(new URL(`_test-fixtures/${name}`, import.meta.url));
}

async function zipFixtures(
  names: string[],
  { stored = false }: { stored?: boolean } = {},
): Promise<Uint8Array> {
  const files = await Promise.all(
    names.map(async (name) => [name, new Uint8Array(await readFixture(name))] as const),
  );

  return zipSync(Object.fromEntries(files), stored ? { level: 0 } : {});
}

function findOffsets({ bytes, pattern }: { bytes: Uint8Array; pattern: Uint8Array }): number[] {
  return Array.from({ length: bytes.length - pattern.length + 1 }, (_, offset) => offset).filter(
    (offset) => pattern.every((byte, index) => bytes[offset + index] === byte),
  );
}

const CENTRAL_HEADER = new TextEncoder().encode("PK\u0001\u0002");

/**
 * Overwrites the uncompressed size each member declares, as a forged archive would. fflate refuses
 * the whole archive when a deflated member declares more than deflate can produce, so forge stored
 * members, whose declared size nothing checks.
 */
function declareSizes({ sizes, zip }: { sizes: number[]; zip: Uint8Array }): Uint8Array {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

  findOffsets({ bytes: zip, pattern: CENTRAL_HEADER }).forEach((offset, index) => {
    view.setUint32(offset + 24, sizes[index] ?? 0, true);
  });

  return zip;
}

/** Rewrites a member's name bytes without the UTF-8 flag, as Russian archives write CP866. */
function rewriteName({ from, to, zip }: { from: string; to: number[]; zip: Uint8Array }) {
  findOffsets({ bytes: zip, pattern: new TextEncoder().encode(from) }).forEach((offset) => {
    zip.set(to, offset);
  });

  return zip;
}

describe(parseDocument, () => {
  it("keeps stacked PDF table counts separate and preserves a number on one line", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("stacked-counts.pdf"),
      contentType: PDF_CONTENT_TYPE,
    });

    expect(parsed.text).toContain("| Physics Chemistry Biology | 14 13 13 |");
    expect(parsed.text).toContain("| Same line | 123456 |");
    expect(parsed.text).toContain("| 10 | Wrapped row number |");
  });

  it("reads a text with a very long run of spaces without holding the server", async () => {
    const text = `Glycolysis${" ".repeat(100_000)}Krebs cycle`;

    const parsed = await parseDocument({
      bytes: new TextEncoder().encode(`\n ${PAGE_BREAK} ${text}\n`),
      contentType: "text/plain",
    });

    expect(parsed.text).toBe(`${PAGE_BREAK} ${text}`);
  });

  it("reads a Word file as text", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("notice.docx"),
      contentType: DOCX_CONTENT_TYPE,
    });

    expect(parsed.text).toContain("A prova objetiva tera 120 questoes de certo ou errado.");
    expect(parsed.images).toStrictEqual([]);
  });

  it("reads a PowerPoint file as text and the images models can read", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("class-slides.pptx"),
      contentType: PPTX_CONTENT_TYPE,
    });

    expect(parsed.text).toContain("Enzimas: cinetica de Michaelis-Menten");
    expect(parsed.pages).toBe(1);
    expect(parsed.images).toStrictEqual([{ data: expect.any(String), mediaType: "image/png" }]);
  });

  it("drops NUL characters, which a stored text can't hold", async () => {
    const parsed = await parseDocument({
      bytes: new TextEncoder().encode("Guia do curso\u0000: módulo 1\u0000"),
      contentType: "text/plain",
    });

    expect(parsed.text).toBe("Guia do curso: módulo 1");
  });

  it("extracts a PDF's text for search and citation checks", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("notice.pdf"),
      contentType: PDF_CONTENT_TYPE,
    });

    expect(parsed.text).toBe("ENEM 2026: 180 questoes objetivas e uma redacao.");
    expect(parsed.pages).toBe(1);
  });

  it("keeps each slide's text on its own page, empty slides included", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("lecture-slides.pptx"),
      contentType: PPTX_CONTENT_TYPE,
    });

    expect(parsed.pages).toBe(3);

    expect(parsed.text?.split(PAGE_BREAK)).toStrictEqual([
      "Glycolysis",
      "",
      "Net yield\n2 ATP per glucose",
    ]);
  });

  it("keeps each PDF page's text on its own page", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("two-pages.pdf"),
      contentType: PDF_CONTENT_TYPE,
    });

    expect(parsed.pages).toBe(2);

    expect(parsed.text?.split(PAGE_BREAK)).toStrictEqual([
      "Page one: enzymes lower activation energy.",
      "Page two: glycolysis yields 2 ATP.",
    ]);
  });

  it("reads Markdown as UTF-8 text even with a charset parameter", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("notes.md"),
      contentType: "text/markdown; charset=utf-8",
    });

    expect(parsed.text).toBe(
      "# Biochemistry notes\n\nEnzymes lower the activation energy of a reaction.",
    );
  });

  it("keeps the start of a text too long for a row, and knows it's cut", async () => {
    const long = `  ${"Edital ".repeat(80_000)}`;
    const parsed = await parseDocument({ bytes: Buffer.from(long), contentType: "text/plain" });

    expect(parsed.text?.startsWith("Edital")).toBe(true);
    expect(isCutText(parsed.text)).toBe(true);
    expect(isCutText("Edital")).toBe(false);
    expect(isCutText(null)).toBe(false);
  });

  it("leaves out a law page's struck-through wording, which the law no longer says", async () => {
    const page = [
      "<p><strike>Art. 4º Configura conflito de interesses o exercício de atividade privada.</strike></p>",
      "<p>Art. 4º O ocupante de cargo deve agir de modo a prevenir conflito de interesses.</p>",
      "<p>§ 2º A ocorrência de conflito <s>exige</s> independe da existência de lesão.</p>",
    ].join("");

    const law = await parseDocument({
      bytes: Buffer.from(page),
      contentType: "text/html",
      topic: "regulation",
    });

    const notice = await parseDocument({ bytes: Buffer.from(page), contentType: "text/html" });

    expect(law.text).toBe(
      "Art. 4º O ocupante de cargo deve agir de modo a prevenir conflito de interesses.\n§ 2º A ocorrência de conflito  independe da existência de lesão.",
    );

    expect(notice.text).toContain("Configura conflito de interesses");
  });

  it("reads a page sent in windows-1252 with no declared charset, as Planalto sends laws", async () => {
    const page = "<p>Presidência da República</p><p>LEI Nº 12.813, DE 16 DE MAIO DE 2013</p>";
    const text = "Presidência da República\nLEI Nº 12.813, DE 16 DE MAIO DE 2013";

    const [html, plain] = await Promise.all([
      parseDocument({ bytes: Buffer.from(page, "latin1"), contentType: "text/html" }),
      parseDocument({ bytes: Buffer.from(text, "latin1"), contentType: "text/plain" }),
    ]);

    expect([html.text, plain.text]).toStrictEqual([text, text]);
  });

  it("reads a note that quotes a <meta> charset in its own encoding", async () => {
    const note = `Write <meta charset="windows-1252"> in the head.\nCafé 日本語`;

    const parsed = await parseDocument({
      bytes: new TextEncoder().encode(note),
      contentType: "text/markdown",
    });

    expect(parsed.text).toBe(note);
  });
});

describe("parseDocument with a ZIP archive", () => {
  it("reads each readable file in archive order under its name, keeping page breaks", async () => {
    const zip = await zipFixtures(["two-pages.pdf", "notice.pdf", "notes.md"]);

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed.text?.split(PAGE_BREAK)).toStrictEqual([
      "two-pages.pdf\nPage one: enzymes lower activation energy.",
      "Page two: glycolysis yields 2 ATP.",
      "notice.pdf\nENEM 2026: 180 questoes objetivas e uma redacao.",
      "notes.md\n# Biochemistry notes\n\nEnzymes lower the activation energy of a reaction.",
    ]);

    expect(parsed.pages).toBe(4);
  });

  it("recognizes a PDF by its header only when the declared type is generic", async () => {
    const bytes = await readFixture("notice.pdf");
    const types = ["", "application/octet-stream", "binary/octet-stream; charset=utf-8"];

    const readings = await Promise.all(
      types.map((contentType) => parseDocument({ bytes, contentType })),
    );

    expect(readings.every((reading) => reading.text?.includes("ENEM 2026"))).toBe(true);

    await expect(
      parseDocument({ bytes: Buffer.from("not a PDF"), contentType: "application/octet-stream" }),
    ).rejects.toThrow("Unsupported document type");
  });

  it("recognizes an archive by its bytes when the server calls it octet-stream", async () => {
    const zip = await zipFixtures(["notice.pdf"]);

    const parsed = await parseDocument({ bytes: zip, contentType: "application/octet-stream" });

    expect(parsed.text).toBe("notice.pdf\nENEM 2026: 180 questoes objetivas e uma redacao.");
  });

  it("reads a Word file the server calls octet-stream as a Word file", async () => {
    const parsed = await parseDocument({
      bytes: await readFixture("notice.docx"),
      contentType: "application/octet-stream",
    });

    expect(parsed.text).toContain("A prova objetiva tera 120 questoes de certo ou errado.");
  });

  it("skips images, nested archives, folders and files that fail to read", async () => {
    const notice = new Uint8Array(await readFixture("notice.pdf"));

    const zip = zipSync({
      "broken.pdf": new TextEncoder().encode("not a PDF"),
      "diagram.png": new Uint8Array(await readFixture("diagram.png")),
      "papers.zip": zipSync({ "inner.pdf": notice }),
      scans: {},
      spec: { "notice.pdf": notice },
    });

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed.text).toBe("spec/notice.pdf\nENEM 2026: 180 questoes objetivas e uma redacao.");
  });

  it("reads an archive with nothing readable as no text", async () => {
    const zip = await zipFixtures(["diagram.png"]);

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed).toStrictEqual({ images: [], pages: null, text: null });
  });

  it("names a member written in CP866 in its own alphabet", async () => {
    const notice = new Uint8Array(await readFixture("notice.pdf"));

    const zip = rewriteName({
      from: "XXXX",
      to: [145, 143, 133, 150],
      zip: zipSync({ "XXXX.pdf": notice }),
    });

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed.text?.split("\n")[0]).toBe("СПЕЦ.pdf");
  });

  it("leaves out members past the size limits, whatever size they declare", async () => {
    const zip = declareSizes({
      sizes: [
        MAX_SOURCE_UPLOAD_BYTES + 1,
        MAX_SOURCE_UPLOAD_BYTES * 0.75,
        MAX_SOURCE_UPLOAD_BYTES * 0.75,
      ],
      zip: await zipFixtures(["notice.pdf", "two-pages.pdf", "typed-with-blank.pdf"], {
        stored: true,
      }),
    });

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed.text?.split(PAGE_BREAK)).toStrictEqual([
      "two-pages.pdf\nPage one: enzymes lower activation energy.",
      "Page two: glycolysis yields 2 ATP.",
    ]);
  });

  it("keeps a NUL in a member's name out of the text", async () => {
    const zip = zipSync({ "notes\u0000.md": new TextEncoder().encode("Enzymes lower energy.") });

    const parsed = await parseDocument({ bytes: zip, contentType: "application/zip" });

    expect(parsed.text).toBe("notes.md\nEnzymes lower energy.");
  });

  it("refuses an archive with too many entries", async () => {
    const zip = zipSync(
      Object.fromEntries(
        Array.from({ length: 1001 }, (_, index) => [`${index}.txt`, new TextEncoder().encode("a")]),
      ),
    );

    await expect(parseDocument({ bytes: zip, contentType: "application/zip" })).rejects.toThrow(
      "more than 1000 entries",
    );
  });
});

describe(hashDocument, () => {
  it("identifies a document with text by its text, so a re-rendered page isn't a change", async () => {
    const bytes = await readFixture("notice.pdf");

    expect(hashDocument({ bytes, text: "Edital" })).toBe(
      hashDocument({ bytes: new Uint8Array([1, 2, 3]), text: "Edital" }),
    );
  });

  it("identifies a document without text by its bytes", async () => {
    const bytes = await readFixture("diagram.png");

    expect(hashDocument({ bytes, text: null })).toBe(
      hashDocument({ bytes: new Uint8Array(bytes), text: null }),
    );

    expect(hashDocument({ bytes, text: null })).not.toBe(
      hashDocument({ bytes: new Uint8Array([1]), text: null }),
    );

    expect(hashDocument({ bytes, text: null })).toMatch(/^[a-f0-9]{64}$/u);
  });
});
