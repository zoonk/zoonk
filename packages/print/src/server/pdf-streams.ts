import {
  PDFArray,
  type PDFDocument,
  PDFName,
  type PDFPage,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream,
} from "pdf-lib";

/** Drawing commands are bytes, not text: Latin-1 keeps each byte as one character. */
export function readStream({ pdf, ref }: { pdf: PDFDocument; ref: PDFRef }): string {
  const stream = pdf.context.lookup(ref);

  return stream instanceof PDFRawStream
    ? Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1")
    : "";
}

export function getContentRefs({ page, pdf }: { page: PDFPage; pdf: PDFDocument }): PDFRef[] {
  const contents = page.node.get(PDFName.of("Contents"));
  const list = contents && pdf.context.lookup(contents);
  const refs = list instanceof PDFArray ? list.asArray() : [contents];
  return refs.filter((ref) => ref instanceof PDFRef);
}

export function readPageContent({ page, pdf }: { page: PDFPage; pdf: PDFDocument }): string {
  return getContentRefs({ page, pdf })
    .map((ref) => readStream({ pdf, ref }))
    .join("\n");
}
