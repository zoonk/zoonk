import { PDFDict, type PDFDocument, PDFName, type PDFPage, PDFRef } from "pdf-lib";
import { markDecoration } from "./mark-decoration";
import { getContentRefs, readPageContent, readStream } from "./pdf-streams";
import { type RepeatedTags, finishTags } from "./pdf-tags";

const LETTERS = PDFName.of("ToUnicode");

function escapeXml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** Says the file is made to PDF/UA, and what it's called. */
function toMetadata(title: string): string {
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/">
<pdfuaid:part>1</pdfuaid:part><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>
</rdf:Description></rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
}

function markPage({
  page,
  pdf,
  repeated,
}: {
  page: PDFPage;
  pdf: PDFDocument;
  repeated: RepeatedTags;
}) {
  const marked = markDecoration(readPageContent({ page, pdf }), repeated.get(page.ref));
  const stream = pdf.context.flateStream(Buffer.from(marked, "latin1"));

  getContentRefs({ page, pdf }).forEach((ref) => pdf.context.delete(ref));
  page.node.set(PDFName.of("Contents"), pdf.context.register(stream));
}

/** Joined letters, as in Arabic or Hindi, get their words from the text beside them and a zero as their own, which PDF/UA refuses. */
function nameJoinedLetters(pdf: PDFDocument) {
  pdf.context.enumerateIndirectObjects().forEach(([, font]) => {
    const ref = font instanceof PDFDict ? font.get(LETTERS) : undefined;

    if (font instanceof PDFDict && ref instanceof PDFRef) {
      const letters = readStream({ pdf, ref }).replaceAll(/> <0000>$/gmu, "> <FFFD>");
      font.set(LETTERS, pdf.context.register(pdf.context.flateStream(letters)));
      pdf.context.delete(ref);
    }
  });
}

/** On both sides of the paper, a document that ends on a front leaves its back empty. */
function startOnFronts({ counts, pdf }: { counts: number[]; pdf: PDFDocument }) {
  const ends = counts.map((_, index) =>
    counts.slice(0, index + 1).reduce((total, count) => total + count, 0),
  );

  ends
    .slice(0, -1)
    .filter((_, index) => (counts[index] ?? 0) % 2 === 1)
    .toReversed()
    .forEach((end) => {
      const { height, width } = pdf.getPage(end - 1).getSize();
      pdf.insertPage(end, [width, height]);
    });
}

/** Makes Chromium's PDF one a screen reader and a printer can trust. */
export async function finishPdf({
  counts,
  pdf,
  sides,
  title,
}: {
  counts: number[];
  pdf: PDFDocument;
  sides: 1 | 2;
  title: string;
}): Promise<Uint8Array> {
  const repeated = finishTags(pdf);

  pdf.getPages().forEach((page) => markPage({ page, pdf, repeated }));
  nameJoinedLetters(pdf);

  if (sides === 2) {
    startOnFronts({ counts, pdf });
  }

  const metadata = pdf.context.stream(Buffer.from(toMetadata(title)), {
    Subtype: "XML",
    Type: "Metadata",
  });

  pdf.catalog.set(PDFName.of("Metadata"), pdf.context.register(metadata));

  pdf.catalog.set(
    PDFName.of("ViewerPreferences"),
    pdf.context.obj({
      DisplayDocTitle: true,
      Duplex: sides === 2 ? "DuplexFlipLongEdge" : "Simplex",
      // Acrobat opens its window at "Actual size", so a sheet a camera reads keeps its millimeters.
      PrintScaling: "None",
    }),
  );

  return pdf.save({ useObjectStreams: true });
}
