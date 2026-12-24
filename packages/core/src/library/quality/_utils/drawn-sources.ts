import { type ConvertedScreen } from "../../steps/written-screens";
import { listDrawnSources } from "./drawn-visuals";

/** A screen that draws an official table names it as a source. */
export function withDrawnSources({
  converted,
  tables,
}: {
  converted: ConvertedScreen;
  tables: Parameters<typeof listDrawnSources>[0];
}): ConvertedScreen {
  return converted.ok && tables.length > 0
    ? { ...converted, sources: listDrawnSources(tables) }
    : converted;
}
