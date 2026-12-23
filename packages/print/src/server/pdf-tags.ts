import {
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFRef,
} from "pdf-lib";

type Tag = { pdf: PDFDocument; tag: PDFDict };

/** The tag numbers to take off each page, by the page's reference. */
export type RepeatedTags = ReadonlyMap<PDFRef, ReadonlySet<number>>;

const KIDS = PDFName.of("K");
const KIND = PDFName.of("S");
const PAGE = PDFName.of("Pg");
const PARENT = PDFName.of("P");
const TAG_NUMBER = PDFName.of("MCID");

function isKind(tag: PDFObject | undefined, kind: string): tag is PDFDict {
  return tag instanceof PDFDict && tag.get(KIND) === PDFName.of(kind);
}

function toKids({ pdf, tag }: Tag): PDFObject[] {
  const kids = tag.get(KIDS);
  const list = kids && pdf.context.lookup(kids);

  if (list instanceof PDFArray) {
    return list.asArray();
  }

  return kids ? [kids] : [];
}

function getChildren({ pdf, tag }: Tag): PDFDict[] {
  return toKids({ pdf, tag })
    .map((kid) => pdf.context.lookup(kid))
    .filter((kid) => kid instanceof PDFDict);
}

function getAll({ pdf, tag }: Tag): PDFDict[] {
  return [tag, ...getChildren({ pdf, tag }).flatMap((child) => getAll({ pdf, tag: child }))];
}

function getRoot(pdf: PDFDocument): PDFDict {
  return pdf.catalog.lookup(PDFName.of("StructTreeRoot"), PDFDict);
}

/** How many pages each document took, from the pages its tags are on. */
export function countPages(pdf: PDFDocument): number[] {
  const pages = new Map<unknown, number>(pdf.getPages().map((page, index) => [page.ref, index]));

  const spans = getAll({ pdf, tag: getRoot(pdf) })
    .filter((tag) => isKind(tag, "Art"))
    .map((tag) =>
      getAll({ pdf, tag }).flatMap((inside) => {
        const page = pages.get(inside.get(PAGE));
        return page === undefined ? [] : [page];
      }),
    );

  // Chromium can tag a document's first line on the page before it too, so a document starts after the last one ends.
  const starts = spans.map((span, index) => {
    const before = spans[index - 1];
    return Math.max(Math.min(...span), before ? Math.max(...before) + 1 : 0);
  });

  return starts.map((start, index) => (starts[index + 1] ?? pages.size) - start);
}

/** PDF/UA wants what a list item says inside a list body, which Chromium leaves out. */
function addListBody({ pdf, ref, tag }: Tag & { ref: PDFRef }) {
  const kids = toKids({ pdf, tag });
  const labels = kids.filter((kid) => isKind(pdf.context.lookup(kid), "Lbl"));
  const rest = kids.filter((kid) => !labels.includes(kid));

  const body = pdf.context.obj({ Type: "StructElem" });
  const bodyRef = pdf.context.register(body);
  const page = tag.get(PAGE);

  body.set(KIND, PDFName.of("LBody"));
  body.set(KIDS, pdf.context.obj(rest));
  body.set(PARENT, ref);

  if (page) {
    body.set(PAGE, page);
  }

  tag.set(KIDS, pdf.context.obj([...labels, bodyRef]));

  getChildren({ pdf, tag: body })
    .filter((child) => child.has(PARENT))
    .forEach((child) => child.set(PARENT, bodyRef));
}

/** What a tag marks on a page other than its own. */
function getMarksElsewhere({ pdf, tag }: Tag) {
  return toKids({ pdf, tag }).flatMap((kid) => {
    const mark = pdf.context.lookup(kid);
    const page = mark instanceof PDFDict ? mark.get(PAGE) : undefined;
    const number = mark instanceof PDFDict ? mark.get(TAG_NUMBER) : undefined;

    return page instanceof PDFRef && number instanceof PDFNumber && page !== tag.get(PAGE)
      ? [{ kid, number: number.asNumber(), page }]
      : [];
  });
}

/** A table's header, drawn again on each page the table goes on to, is read once. */
function dropRepeatedHeaders(pdf: PDFDocument): RepeatedTags {
  const repeated = new Map<PDFRef, Set<number>>();

  getAll({ pdf, tag: getRoot(pdf) })
    .filter((tag) => isKind(tag, "TH"))
    .flatMap((tag) => getAll({ pdf, tag }))
    .forEach((tag) => {
      const marks = getMarksElsewhere({ pdf, tag });

      if (marks.length === 0) {
        return;
      }

      const dropped = new Set(marks.map(({ kid }) => kid));
      const kept = toKids({ pdf, tag }).filter((kid) => !dropped.has(kid));
      tag.set(KIDS, pdf.context.obj(kept));

      marks.forEach(({ number, page }) => {
        repeated.set(page, (repeated.get(page) ?? new Set()).add(number));
      });
    });

  return repeated;
}

/** Turns Chromium's tags into the ones PDF/UA asks for, and says which marks on the pages no longer have one. */
export function finishTags(pdf: PDFDocument): RepeatedTags {
  getRoot(pdf).set(PDFName.of("RoleMap"), pdf.context.obj({ Em: "Span", Strong: "Span" }));

  pdf.context
    .enumerateIndirectObjects()
    .filter((entry): entry is [PDFRef, PDFDict] => isKind(entry[1], "LI"))
    .forEach(([ref, tag]) => addListBody({ pdf, ref, tag }));

  return dropRepeatedHeaders(pdf);
}
