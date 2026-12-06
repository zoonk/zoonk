import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type ExamWordsPlan,
  listExamWordLanguages,
  planExamWords,
  translateExamWordBatch,
} from "@zoonk/core/library/exams/words/ensure-exam-words";
import { type ExamText } from "@zoonk/core/library/exams/words/exam-text";
import { type ResearchAnalytics } from "../_utils/research-analytics";

export async function planExamWordsStep(input: {
  examBlueprintId: string;
  incoming?: ExamText;
  language: string;
}): Promise<ExamWordsPlan> {
  "use step";

  return planExamWords(input);
}

export async function translateExamWordsStep({
  analytics,
  examBlueprintId,
  incoming,
  language,
  lines,
  wait,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  incoming?: ExamText;
  language: string;
  lines: ExamWordsPlan["names"][number];
  wait: CallWait;
}): Promise<void> {
  "use step";

  await translateExamWordBatch({
    analytics,
    examBlueprintId,
    incoming,
    language,
    lines,
    serviceTier: chooseServiceTier({ wait }),
  });
}

export async function listExamWordLanguagesStep(examBlueprintId: string): Promise<string[]> {
  "use step";

  return listExamWordLanguages(examBlueprintId);
}
