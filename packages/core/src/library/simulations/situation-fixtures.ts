import { type Situation, situationSchema } from "../steps/contract/simulation-content";
import atomicLight from "./golden/atomic-light.json";
import casaAbril from "./golden/casa-abril.json";
import parcelamento from "./golden/parcelamento.json";

export const goldenSituations = {
  atomicLight: situationSchema.parse(atomicLight),
  casaAbril: situationSchema.parse(casaAbril),
  parcelamento: situationSchema.parse(parcelamento),
} satisfies Record<string, Situation>;
