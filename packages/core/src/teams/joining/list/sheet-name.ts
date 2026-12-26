/** What a workbook calls a sheet nobody named, and a year, which says nothing of who or what is on it. */
const UNNAMED_SHEET =
  /^(?:sheet|plan|planilha|página|hoja|tabelle|blatt|feuil(?:le)?|foglio|arkusz|sayfa|シート|시트)?\s*\d*$/iu;

export function isUnnamedSheet(name: string | null): boolean {
  return UNNAMED_SHEET.test((name ?? "").trim());
}
