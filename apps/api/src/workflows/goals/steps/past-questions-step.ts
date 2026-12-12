import { importPastQuestions } from "@zoonk/core/library/items/import-past-questions";
import {
  type PastPaperTarget,
  listPastQuestionPapers,
} from "@zoonk/core/library/items/past-questions";

export async function listPastQuestionPapersStep(goalId: string): Promise<PastPaperTarget[]> {
  "use step";

  return listPastQuestionPapers({ goalId });
}

export async function importPastQuestionsStep(input: Parameters<typeof importPastQuestions>[0]) {
  "use step";
  return importPastQuestions(input);
}
