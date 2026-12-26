import { BRAZIL_STATES } from "@zoonk/utils/brazil-states";
import { type BaseMapRegionTone } from "../../src/library/activities/base-maps/base-map-drawing";
import { type Continent } from "./continents";

/** The names on our maps, in English. */
export const BRAZIL_STATE_LABELS: Readonly<Record<string, string>> = {
  ...BRAZIL_STATES,
  DF: "Federal District",
};

export const CONTINENT_TONES: Record<Continent, BaseMapRegionTone> = {
  africa: "groupC",
  antarctica: "context",
  asia: "groupB",
  europe: "groupA",
  northAmerica: "groupA",
  oceania: "groupC",
  southAmerica: "groupB",
};

export const CONTINENT_LABELS = [
  { key: "africa", position: "20 5", text: "Africa" },
  { key: "antarctica", position: "20 -80", text: "Antarctica" },
  { key: "asia", position: "95 48", text: "Asia" },
  { key: "europe", position: "22 53", text: "Europe" },
  { key: "northAmerica", position: "-102 45", text: "North America" },
  { key: "oceania", position: "134 -25", text: "Oceania" },
  { key: "southAmerica", position: "-60 -12", text: "South America" },
] as const satisfies readonly { key: string; position: string; text: string }[];
