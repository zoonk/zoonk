import { type Activity, type Count, type RequirementCondition } from "../../requirement-contract";

/** From how many employees a workplace has a CIPA, by its grade of risk: NR-5, Quadro I. */
const SMALLEST = [
  { grades: { max: 1 }, people: 81 },
  { grades: { max: 2, min: 2 }, people: 51 },
  { grades: { min: 3 }, people: 20 },
];

function listSizes(of: Count, does?: Activity[]): RequirementCondition[] {
  return SMALLEST.map(({ grades, people }) => ({
    count: { min: people, of },
    ...(does && { does }),
    riskGrade: grades,
  }));
}

/** Whoever works at its clients' counts everybody in the state, in one CIPA for them all (5.8.1). */
export const HAS_CIPA: RequirementCondition[] = [
  { is: { hasCipa: true } },
  ...listSizes("inWorkplace"),
  ...listSizes("inState", ["cleansBuildings"]),
];

/** A workplace too small for one. The first is too small at any grade. */
export const TOO_SMALL_FOR_CIPA: RequirementCondition[] = [
  { count: { max: 19, of: "company" } },
  ...SMALLEST.map(({ grades, people }) => ({
    count: { max: people - 1, of: "inWorkplace" as const },
    riskGrade: grades,
  })),
];
