import { type Situation, situationSchema } from "../steps/contract/simulation-content";
import atomicLight from "./golden/atomic-light.json";
import parcelamento from "./golden/parcelamento.json";

/** The hand-written situations the golden corpus runs on every platform. */
export const goldenSituations = {
  atomicLight: situationSchema.parse(atomicLight),
  parcelamento: situationSchema.parse(parcelamento),
} satisfies Record<string, Situation>;
