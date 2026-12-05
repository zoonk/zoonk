import { type RegionRule } from "./compose-regions";
import { BRAZIL_STATES } from "./map-names";

export const BRAZIL_REGION_STATES = {
  centralWest: ["DF", "GO", "MS", "MT"],
  north: ["AC", "AM", "AP", "PA", "RO", "RR", "TO"],
  northeast: ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"],
  south: ["PR", "RS", "SC"],
  southeast: ["ES", "MG", "RJ", "SP"],
} as const;
export const BRAZIL_REGION_RULES: readonly RegionRule[] = [
  {
    id: "BR-N",
    members: BRAZIL_REGION_STATES.north.map((id) => BRAZIL_STATES[id] ?? id),
    name: "North",
    tone: "focus",
  },
  {
    id: "BR-NE",
    members: BRAZIL_REGION_STATES.northeast.map((id) => BRAZIL_STATES[id] ?? id),
    name: "Northeast",
    tone: "focus",
  },
  {
    id: "BR-CO",
    members: BRAZIL_REGION_STATES.centralWest.map((id) => BRAZIL_STATES[id] ?? id),
    name: "Central-West",
    tone: "focus",
  },
  {
    id: "BR-SE",
    members: BRAZIL_REGION_STATES.southeast.map((id) => BRAZIL_STATES[id] ?? id),
    name: "Southeast",
    tone: "focus",
  },
  {
    id: "BR-S",
    members: BRAZIL_REGION_STATES.south.map((id) => BRAZIL_STATES[id] ?? id),
    name: "South",
    tone: "focus",
  },
];
