import { type ConfirmedDataTable, type DataObservation } from "../data-tables/confirmed-data-table";

function formatPrinted(observation: DataObservation): string {
  if (observation.status === "suppressed") {
    return `suppressed by the publisher (printed "${observation.printed}"), never drawn`;
  }

  if (observation.status === "missing") {
    return `no value published (printed "${observation.printed}"), never drawn as 0`;
  }

  return observation.printed;
}

function formatObservation(observation: DataObservation): string {
  const label = observation.column ? `${observation.row} | ${observation.column}` : observation.row;
  return `- ${observation.id}: ${label}: ${formatPrinted(observation)}`;
}

function formatFacts(table: ConfirmedDataTable): string {
  return [
    `Measure: ${table.measure}`,
    table.population && `Population: ${table.population}`,
    table.geography && `Geography: ${table.geography}`,
    `Period: ${table.period}`,
    `Unit: ${table.unit ?? "none printed"}`,
  ]
    .filter(Boolean)
    .join("; ");
}

function formatTable(table: ConfirmedDataTable): string {
  return [
    `TABLE ${table.id}`,
    `Citation: ${table.publisher}, ${table.publication}`,
    `Title: ${table.title}`,
    formatFacts(table),
    `Labels are in: ${table.language}`,
    "Observations:",
    ...table.observations.map((observation) => formatObservation(observation)),
  ].join("\n");
}

/**
 * The official tables a writer may draw from: each table's id, citation, facts and observation ids
 * with the values as published. Undefined when there are none.
 */
export function formatDataTables(tables: readonly ConfirmedDataTable[]): string | undefined {
  return tables.length > 0 ? tables.map((table) => formatTable(table)).join("\n\n") : undefined;
}
