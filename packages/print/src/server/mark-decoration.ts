import { type PdfOperation, readOperations } from "./pdf-operations";

const STARTS_MARKED = new Set(["BDC", "BMC"]);
const STARTS_PATH = new Set(["m", "re"]);
const PAINTS_PATH = new Set(["B", "B*", "F", "S", "b", "b*", "f", "f*", "s"]);
const PAINTS_ALONE = new Set(["'", '"', "Do", "TJ", "Tj", "sh"]);

const TAGGED = /\/\w+ <<\/MCID (?<number>\d+) >>BDC/gu;

type Scan = { depth: number; found: { end: number; start: number }[]; path: number | null };

function scanOperation(scan: Scan, { end, name, start }: PdfOperation): Scan {
  if (STARTS_MARKED.has(name)) {
    return { ...scan, depth: scan.depth + 1 };
  }

  if (name === "EMC") {
    return { ...scan, depth: scan.depth - 1 };
  }

  if (scan.depth > 0) {
    return scan;
  }

  if (STARTS_PATH.has(name)) {
    return { ...scan, path: scan.path ?? start };
  }

  if (PAINTS_PATH.has(name)) {
    scan.found.push({ end, start: scan.path ?? start });
    return { ...scan, path: null };
  }

  if (PAINTS_ALONE.has(name)) {
    scan.found.push({ end, start });
  }

  return name === "n" ? { ...scan, path: null } : scan;
}

/** Takes a tag off what it marks, such as a table's header drawn again on its next page. */
function dropTags({ content, tags }: { content: string; tags: ReadonlySet<number> }): string {
  return content.replaceAll(TAGGED, (mark, number: string) =>
    tags.has(Number(number)) ? "/Artifact BMC" : mark,
  );
}

/**
 * Chromium tags what a screen reader reads and leaves the rest unmarked: page footers, rules and
 * what `aria-hidden` covers. PDF/UA wants the rest marked too, as an artifact, so a reader knows it
 * may skip it.
 */
export function markDecoration(drawn: string, repeated: ReadonlySet<number> = new Set()): string {
  const content = dropTags({ content: drawn, tags: repeated });

  const { found } = [...readOperations(content)].reduce<Scan>(
    (scan, operation) => scanOperation(scan, operation),
    { depth: 0, found: [], path: null },
  );

  const pieces = found.map(({ end, start }, index) => {
    const before = content.slice(found[index - 1]?.end ?? 0, start);
    return `${before}/Artifact BMC\n${content.slice(start, end)}\nEMC`;
  });

  return [...pieces, content.slice(found.at(-1)?.end ?? 0)].join("");
}
