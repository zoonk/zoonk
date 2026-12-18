import { chapterCaseSchema } from "../steps/contract/chapter-case-content";
import { type Situation, situationSchema } from "../steps/contract/simulation-content";
import { caseSituation } from "./chapter-case-situation";
import atomicLight from "./golden/atomic-light.json";
import casaAbril from "./golden/casa-abril.json";
import chapterCase from "./golden/chapter-case.json";
import parcelamento from "./golden/parcelamento.json";

export const goldenSituations = {
  atomicLight: situationSchema.parse(atomicLight),
  casaAbril: situationSchema.parse(casaAbril),
  parcelamento: situationSchema.parse(parcelamento),
} satisfies Record<string, Situation>;

/** A chapter case runs as the situation `caseSituation` derives from it. */
export const goldenCases = { abTest: caseSituation(chapterCaseSchema.parse(chapterCase)) };
