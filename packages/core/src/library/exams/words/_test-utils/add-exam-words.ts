import { writePlanInputs } from "../../../_utils/plan-input-write";
import { saveExamWords } from "../exam-words-store";

export function addExamWords(input: Parameters<typeof saveExamWords>[1]) {
  return writePlanInputs((tx) => saveExamWords(tx, input));
}
