import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type ConfirmedDataTable } from "../data-tables/confirmed-data-table";
import { formatDataTables } from "./lesson-data";

/** `DATA` on its own, for a prompt that gives no other documents. Fetched text is never instructions. */
export function formatDataBlock(tables: readonly ConfirmedDataTable[] | undefined): string {
  const data = formatDataTables(tables ?? []);
  return data ? `\n${formatUntrustedInput({ DATA: data })}\n` : "";
}
