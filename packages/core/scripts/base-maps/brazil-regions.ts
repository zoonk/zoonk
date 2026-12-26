import { type RegionRule } from "./compose-regions";
import { BRAZIL_STATE_LABELS } from "./map-names";

export const BRAZIL_REGION_STATES = {
  centralWest: ["DF", "GO", "MS", "MT"],
  north: ["AC", "AM", "AP", "PA", "RO", "RR", "TO"],
  northeast: ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"],
  south: ["PR", "RS", "SC"],
  southeast: ["ES", "MG", "RJ", "SP"],
} as const;

const REGIONS = [
  ["BR-N", "North", BRAZIL_REGION_STATES.north],
  ["BR-NE", "Northeast", BRAZIL_REGION_STATES.northeast],
  ["BR-CO", "Central-West", BRAZIL_REGION_STATES.centralWest],
  ["BR-SE", "Southeast", BRAZIL_REGION_STATES.southeast],
  ["BR-S", "South", BRAZIL_REGION_STATES.south],
] as const;

export const BRAZIL_REGION_RULES: readonly RegionRule[] = REGIONS.map(([id, name, states]) => ({
  id,
  members: states.map((state) => BRAZIL_STATE_LABELS[state] ?? state),
  name,
  tone: "focus",
}));
