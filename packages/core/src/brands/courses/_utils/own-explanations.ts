import { type AnswerExplanation } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";

/**
 * Why a typed answer is wrong, as a company may read it. Our AI explains whatever people type and
 * saves it with their words, which they never agreed to share, so those are only counted.
 */
export function splitExplanations(rows: readonly AnswerExplanation[]): {
  hiddenExplanations: number;
  own: AnswerExplanation[];
} {
  const own = rows.filter(({ model }) => model === COMPANY_WRITER);
  return { hiddenExplanations: rows.length - own.length, own };
}
