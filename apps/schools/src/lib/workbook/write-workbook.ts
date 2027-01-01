import { makeZip } from "client-zip";

/** `long` is words that wrap, `month` a day shown as its month, and `percent` a share from 0 to 1. */
type CellKind = "day" | "long" | "month" | "number" | "percent" | "text";
type Value = number | string | null;

/** What a column is called, what it means and how it's shown. None goes in a file without all three. */
export type Column = { heading: string; kind: CellKind; meaning: string; width: number };

export type Tab = {
  /** What's in it, for the tab that explains the file. */
  about: string;
  columns: readonly Column[];
  name: string;
  /** A few at a time, so a large school's are never all in memory. */
  rows: AsyncIterable<readonly (readonly Value[])[]>;
};

export type Workbook = {
  /** Over what each tab is: whose it is, the day it was made, who may read it. */
  facts: readonly string[];
  /** What the tab that explains the rest is called. */
  readMe: string;
  tabs: readonly Tab[];
  title: string;
};

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const TYPES = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Where each look is in the list of `STYLES`. */
const LOOKS = { bold: 1, day: 2, long: 3, month: 4, number: 0, percent: 5, text: 0, title: 6 };

const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="mmmm yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** What XML can't hold at all, such as a control character somebody pasted in a name. */
const UNWRITABLE = /[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu;

const ENTITIES: Record<string, string> = { '"': "&quot;", "&": "&amp;", "<": "&lt;", ">": "&gt;" };

const toXml = (text: string) =>
  text.replaceAll(UNWRITABLE, "").replaceAll(/["&<>]/gu, (sign) => ENTITIES[sign] ?? sign);

const ALPHABET = 26;
const FIRST_LETTER = 65;

/** 0 is A, 25 is Z and 26 is AA. */
function toLetters(index: number): string {
  const last = String.fromCodePoint(FIRST_LETTER + (index % ALPHABET));
  return index < ALPHABET ? last : `${toLetters(Math.floor(index / ALPHABET) - 1)}${last}`;
}

const MS_PER_DAY = 86_400_000;
/** The day a spreadsheet counts from. */
const DAY_ZERO = Date.parse("1899-12-30");

type Cell = { look: keyof typeof LOOKS; value: Value };

/** Text is always text, so a name that starts with "=" is never run. */
function toCell({ look, value }: Cell, place: string): string {
  if (value === null || value === "") {
    return "";
  }

  const start = `<c r="${place}" s="${LOOKS[look]}"`;

  if (typeof value === "number") {
    return `${start}><v>${value}</v></c>`;
  }

  return look === "day" || look === "month"
    ? `${start}><v>${Math.round((Date.parse(value) - DAY_ZERO) / MS_PER_DAY)}</v></c>`
    : `${start} t="inlineStr"><is><t xml:space="preserve">${toXml(value)}</t></is></c>`;
}

const toRow = (cells: readonly Cell[], row: number) =>
  `<row r="${row}">${cells.map((cell, index) => toCell(cell, `${toLetters(index)}${row}`)).join("")}</row>`;

const toWidths = (widths: readonly number[]) =>
  `<cols>${widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join("")}</cols>`;

/** A table whose headings stay in sight, and can each be filtered by. */
async function* writeTab({ columns, rows }: Tab): AsyncGenerator<string> {
  yield `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${toWidths(
    columns.map(({ width }) => width),
  )}<sheetData>${toRow(
    columns.map(({ heading }) => ({ look: "bold", value: heading })),
    1,
  )}`;

  const toCells = (values: readonly Value[]) =>
    values.map((value, at): Cell => ({ look: columns[at]?.kind ?? "text", value }));

  let last = 1;

  for await (const some of rows) {
    const first = last + 1;

    // The zip takes an empty piece for the file's end, and the sheet would stay open.
    if (some.length > 0) {
      yield some.map((values, index) => toRow(toCells(values), first + index)).join("");
    }

    last += some.length;
  }

  yield `</sheetData><autoFilter ref="A1:${toLetters(columns.length - 1)}${last}"/></worksheet>`;
}

const READ_ME_WIDTHS = { meaning: 96, name: 30 };

/** What the file is, each of its tabs and each of their columns, from the very definitions they're written with. */
function writeReadMe({ facts, tabs, title }: Workbook): string {
  const lines: Cell[][] = [
    [{ look: "title", value: title }],
    ...facts.map((fact): Cell[] => [
      { look: "text", value: null },
      { look: "long", value: fact },
    ]),
    ...tabs.flatMap(({ about, columns, name }): Cell[][] => [
      [],
      [
        { look: "title", value: name },
        { look: "long", value: about },
      ],
      ...columns.map(({ heading, meaning }): Cell[] => [
        { look: "bold", value: heading },
        { look: "long", value: meaning },
      ]),
    ]),
  ];

  return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0" showGridLines="0" tabSelected="1"/></sheetViews>${toWidths([READ_ME_WIDTHS.name, READ_ME_WIDTHS.meaning])}<sheetData>${lines.map((cells, index) => toRow(cells, index + 1)).join("")}</sheetData></worksheet>`;
}

const LONGEST_NAME = 31;

/** A tab's name has no more than 31 letters, none of these signs, and is its own. */
function toTabNames(names: readonly string[]): string[] {
  const taken = new Set<string>();

  return names.map((name) => {
    const plain = name
      .replaceAll(/[*/:?[\\\]]/gu, " ")
      .trim()
      .slice(0, LONGEST_NAME);

    const isTaken = taken.has(plain.toLowerCase());
    const own = isTaken ? `${plain.slice(0, LONGEST_NAME - 3)} ${taken.size + 1}` : plain;
    taken.add(own.toLowerCase());
    return own;
  });
}

/**
 * Without a size, a streamed file says it needs a newer zip than a spreadsheet may have, and Excel and LibreOffice refuse
 * it. The zip counts the real one as it's written.
 */
const SAYS_ITS_SIZE = 0;

const sheetPath = (index: number) => `worksheets/sheet${index + 1}.xml`;

async function* listFiles(
  workbook: Workbook,
): AsyncGenerator<{
  compress: boolean;
  input: AsyncIterable<string> | string;
  name: string;
  size?: number;
}> {
  const names = toTabNames([workbook.readMe, ...workbook.tabs.map(({ name }) => name)]);

  const sheets = names.map(
    (name, index) => `<sheet name="${toXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
  );

  const links = names.map(
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="${sheetPath(index)}"/>`,
  );

  const types = names.map(
    (_, index) =>
      `<Override PartName="/xl/${sheetPath(index)}" ContentType="${TYPES}.worksheet+xml"/>`,
  );

  const files = {
    "[Content_Types].xml": `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPES}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TYPES}.styles+xml"/>${types.join("")}</Types>`,
    "_rels/.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels": `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${links.join("")}<Relationship Id="rId${names.length + 1}" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/workbook.xml": `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>${sheets.join("")}</sheets></workbook>`,
    [`xl/${sheetPath(0)}`]: writeReadMe(workbook),
  };

  for (const [name, input] of Object.entries(files)) {
    yield { compress: true, input, name };
  }

  for (const [index, tab] of workbook.tabs.entries()) {
    yield {
      compress: true,
      input: writeTab(tab),
      name: `xl/${sheetPath(index + 1)}`,
      size: SAYS_ITS_SIZE,
    };
  }
}

export const WORKBOOK_TYPE = `${TYPES}.sheet`;

/** An `.xlsx`, written as it's read: the same zip a school's records go in, with a spreadsheet's files inside. */
export function writeWorkbook(workbook: Workbook): ReadableStream<Uint8Array> {
  return makeZip(listFiles(workbook));
}
