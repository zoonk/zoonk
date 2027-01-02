import { type LawCard } from "../../requirement-contract";
import { SAFETY_ACT, SAFETY_ORDER_NORTHERN_IRELAND } from "./texts/safety";

const words = { en: "A fine. For a person at fault, up to 2 years in prison too" };

const BRITISH = {
  from: [
    { article: "section 33(1)(c)", text: SAFETY_ACT.id },
    { article: "schedule 3A", text: SAFETY_ACT.id },
  ],
  kind: "says" as const,
  words,
};

const NORTHERN_IRISH = {
  from: [
    { article: "article 31(1)(c)", text: SAFETY_ORDER_NORTHERN_IRELAND.id },
    { article: "schedule 3A", text: SAFETY_ORDER_NORTHERN_IRELAND.id },
  ],
  kind: "says" as const,
  words,
};

/** Every regulation made under the safety laws has the same penalty. */
export const BRITISH_SAFETY_COST: LawCard["cost"] = [BRITISH];
export const NORTHERN_IRISH_SAFETY_COST: LawCard["cost"] = [NORTHERN_IRISH];

/** Said once, since both say the same. */
export const SAFETY_COST: LawCard["cost"] = [
  { ...BRITISH, from: [...BRITISH.from, ...NORTHERN_IRISH.from] },
];

export const SAFETY_COST_TEXTS = [SAFETY_ACT, SAFETY_ORDER_NORTHERN_IRELAND];
