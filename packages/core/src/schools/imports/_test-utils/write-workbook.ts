import { strToU8, zipSync } from "fflate";

/** A number may carry how Excel shows it: a date is a count of days, and "00045" is 45. */
export type WorkbookCell = number | string | { format: string; value: number } | null;

export type WorkbookSheet = {
  hidden?: boolean;
  merged?: string[];
  name: string;
  rows: WorkbookCell[][];
};

const EXCEL_EPOCH = Date.parse("1899-12-30T00:00:00Z");
const MS_PER_DAY = 86_400_000;
const LETTERS = 26;
const FIRST_LETTER = 65;
const FIRST_FORMAT = 164;
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

export function excelDate(day: string, format = "dd/mm/yyyy"): WorkbookCell {
  return { format, value: (Date.parse(day) - EXCEL_EPOCH) / MS_PER_DAY };
}

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function columnName(index: number): string {
  const letter = String.fromCodePoint(FIRST_LETTER + (index % LETTERS));
  return index < LETTERS ? letter : `${columnName(Math.floor(index / LETTERS) - 1)}${letter}`;
}

/** The bytes Excel would save, with its shared texts, its merged cells and its number formats. */
export function writeWorkbook(sheets: WorkbookSheet[]): Uint8Array {
  const cells = sheets.flatMap(({ rows }) => rows.flat());
  const texts = [...new Set(cells.filter((cell) => typeof cell === "string"))];
  const textPlaces = new Map(texts.map((text, index) => [text, index]));

  const formats = [
    ...new Set(cells.flatMap((cell) => (cell && typeof cell === "object" ? [cell.format] : []))),
  ];

  const writeCell = (cell: WorkbookCell, place: string) => {
    if (cell === null) {
      return "";
    }

    if (typeof cell === "string") {
      return `<c r="${place}" t="s"><v>${textPlaces.get(cell)}</v></c>`;
    }

    return typeof cell === "number"
      ? `<c r="${place}"><v>${cell}</v></c>`
      : `<c r="${place}" s="${formats.indexOf(cell.format) + 1}"><v>${cell.value}</v></c>`;
  };

  const writeSheet = ({ merged = [], rows }: WorkbookSheet) =>
    `<worksheet ${MAIN}><sheetData>${rows
      .map(
        (row, index) =>
          `<row r="${index + 1}">${row
            .map((cell, column) => writeCell(cell, `${columnName(column)}${index + 1}`))
            .join("")}</row>`,
      )
      .join("")}</sheetData>${
      merged.length > 0
        ? `<mergeCells count="${merged.length}">${merged.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
        : ""
    }</worksheet>`;

  const files = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${SHEET_TYPE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${SHEET_TYPE}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${SHEET_TYPE}.sharedStrings+xml"/>${sheets
      .map(
        (_, index) =>
          `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${SHEET_TYPE}.worksheet+xml"/>`,
      )
      .join("")}</Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${sheets
      .map(
        (_, index) =>
          `<Relationship Id="rId${index + 1}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
      )
      .join(
        "",
      )}<Relationship Id="rIdStyles" Type="${OFFICE}/styles" Target="styles.xml"/><Relationship Id="rIdTexts" Type="${OFFICE}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    "xl/sharedStrings.xml": `<sst ${MAIN} count="${texts.length}" uniqueCount="${texts.length}">${texts
      .map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`)
      .join("")}</sst>`,
    "xl/styles.xml": `<styleSheet ${MAIN}><numFmts count="${formats.length}">${formats
      .map(
        (format, index) =>
          `<numFmt numFmtId="${FIRST_FORMAT + index}" formatCode="${escapeXml(format)}"/>`,
      )
      .join("")}</numFmts><cellXfs count="${formats.length + 1}"><xf numFmtId="0"/>${formats
      .map((_, index) => `<xf numFmtId="${FIRST_FORMAT + index}" applyNumberFormat="1"/>`)
      .join("")}</cellXfs></styleSheet>`,
    "xl/workbook.xml": `<workbook ${MAIN} xmlns:r="${OFFICE}"><sheets>${sheets
      .map(
        ({ hidden, name }, index) =>
          `<sheet name="${escapeXml(name)}" sheetId="${index + 1}"${hidden ? ' state="hidden"' : ""} r:id="rId${index + 1}"/>`,
      )
      .join("")}</sheets></workbook>`,
    ...Object.fromEntries(
      sheets.map((sheet, index) => [`xl/worksheets/sheet${index + 1}.xml`, writeSheet(sheet)]),
    ),
  };

  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, xml]) => [
        name,
        strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`),
      ]),
    ),
  );
}
