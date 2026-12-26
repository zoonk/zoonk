import { PAGE_MARGIN, PAPERS, type Paper } from "./paper";

const HEX = 16;

/** Ids become CSS names, so what a name can't hold is written as its code. */
export function toPageName(id: string): string {
  return `sheet-${id.replaceAll(/[^\dA-Za-z-]/gu, (char) => `_${char.codePointAt(0)?.toString(HEX)}_`)}`;
}

function toCssString(text: string): string {
  return `"${text.replaceAll(/["\\\p{Cc}]/gu, (char) => `\\${char.codePointAt(0)?.toString(HEX)} `)}"`;
}

const FOOTER_TEXT = "font: 8pt/1.2 var(--print-font); color: black; vertical-align: top;";

/** The footer says whose page this is, so a page that leaves the pile finds its way back. */
export function documentPageRule({
  footer,
  isInSet = false,
  name,
  paper,
}: {
  footer: string | null;
  /** One of many in a file the browser prints: it counts its own pages, and nobody knows how many yet. */
  isInSet?: boolean;
  name: string;
  paper: Paper;
}): string {
  const { height, width } = PAPERS[paper];
  const size = `size: ${width}mm ${height}mm;`;

  if (footer === null) {
    return `@page ${name} { ${size} margin: 0; }`;
  }

  const number = isInSet ? `counter(${name})` : 'counter(page) " / " counter(pages)';
  const counted = isInSet ? `counter-increment: ${name}; ` : "";

  return `@page ${name} { ${counted}${size} margin: ${PAGE_MARGIN.top}mm ${PAGE_MARGIN.side}mm ${PAGE_MARGIN.bottom}mm;
@bottom-left { content: ${toCssString(footer)}; ${FOOTER_TEXT} padding: 4mm 6mm 0 0; text-align: left; }
@bottom-right { content: ${number}; ${FOOTER_TEXT} padding-top: 4mm; text-align: right; white-space: nowrap; width: 20mm; } }`;
}

/**
 * Chromium numbers a file's pages from its first to its last, and a named page can only count its
 * own with a counter of its own, so each document in a set gets one.
 */
export function numberOwnPagesRule({ name, pages }: { name: string; pages: number }): string {
  return `@page ${name} { counter-increment: ${name}; @bottom-right { content: counter(${name}) " / ${pages}"; } }`;
}
