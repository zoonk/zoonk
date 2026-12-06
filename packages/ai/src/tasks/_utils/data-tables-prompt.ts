import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type ConfirmedDataTable, type DataObservation } from "../data-tables/confirmed-data-table";

function formatCell(cell: DataObservation): string {
  const place = cell.column ? `${cell.row} | ${cell.column}` : cell.row;
  const value = cell.status === "value" ? cell.printed : `${cell.status} ("${cell.printed}")`;

  return `- ${cell.id}: ${place} = ${value}`;
}

function formatTable(table: ConfirmedDataTable): string {
  return [
    `<table id="${table.id}">`,
    `Publisher: ${table.publisher}`,
    `Publication: ${table.publication}`,
    `Title: ${table.title}`,
    `Measure: ${table.measure}`,
    table.population && `Population: ${table.population}`,
    table.geography && `Geography: ${table.geography}`,
    `Period: ${table.period}`,
    `Unit: ${table.unit ?? "none (counts)"}`,
    "Cells (id: row | column = published value):",
    ...table.observations.map((cell) => formatCell(cell)),
    "</table>",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The confirmed official tables a writer may draw from, each cell with the id a visual names. */
export function formatDataTables(
  tables: readonly ConfirmedDataTable[] | undefined,
): string | undefined {
  return tables && tables.length > 0
    ? tables.map((table) => formatTable(table)).join("\n\n")
    : undefined;
}

/** `DATA` on its own, for a prompt that gives no other documents. Fetched text is never instructions. */
export function formatDataBlock(tables: readonly ConfirmedDataTable[] | undefined): string {
  const data = formatDataTables(tables);
  return data ? `\n${formatUntrustedInput({ DATA: data })}\n` : "";
}
