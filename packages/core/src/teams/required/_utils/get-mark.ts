import { type Requirement } from "../../../requirements/requirement-contract";

const USUAL_MARK = 80;
const PERCENT = 100;

/** In percent. */
export function getMark({ check }: Requirement): number {
  const [asked] = check.flatMap(({ mark }) => mark ?? []);
  return asked ? Math.round(asked * PERCENT) : USUAL_MARK;
}
