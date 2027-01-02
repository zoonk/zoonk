import { strToU8, zipSync } from "fflate";

export const WORKBOOK_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

type Tab = { isHidden?: boolean; merged?: string; name: string; rows: (number | string)[][] };

function toCell(value: number | string, place: string): string {
  if (value === "") {
    return "";
  }

  return typeof value === "number"
    ? `<c r="${place}" s="1"><v>${value}</v></c>`
    : `<c r="${place}" t="inlineStr"><is><t>${value}</t></is></c>`;
}

/** A, B … Z, AA, AB. */
function toLetters(at: number): string {
  const LETTERS = 26;
  const last = String.fromCodePoint((at % LETTERS) + ("A".codePointAt(0) ?? 0));
  return at < LETTERS ? last : `${toLetters(Math.floor(at / LETTERS) - 1)}${last}`;
}

export function makeWorkbook(tabs: readonly Tab[]): Uint8Array {
  const sheets = tabs.map(({ merged, rows }) => {
    const lines = rows.map((row, index) => {
      const cells = row.map((cell, at) => toCell(cell, `${toLetters(at)}${index + 1}`));
      return `<row r="${index + 1}">${cells.join("")}</row>`;
    });

    const merges = merged ? `<mergeCells><mergeCell ref="${merged}"/></mergeCells>` : "";
    return `<worksheet xmlns="${MAIN}"><sheetData>${lines.join("")}</sheetData>${merges}</worksheet>`;
  });

  const names = tabs.map(
    ({ isHidden, name }, index) =>
      `<sheet name="${name}" sheetId="${index + 1}" r:id="rId${index + 1}"${isHidden ? ' state="hidden"' : ""}/>`,
  );

  const links = tabs.map(
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="${RELATIONS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  );

  const files = {
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELATIONS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${links.join("")}<Relationship Id="styles" Type="${RELATIONS}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d/m/yy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    "xl/workbook.xml": `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><sheets>${names.join("")}</sheets></workbook>`,
    ...Object.fromEntries(
      sheets.map((sheet, index) => [`xl/worksheets/sheet${index + 1}.xml`, sheet]),
    ),
  };

  return zipSync(
    Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])),
  );
}
