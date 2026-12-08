import { findChoiceOptions } from "@zoonk/ai/tasks/research/find-choice-options";
import {
  findChoiceOptionsLookup,
  recordChoiceOptions,
} from "@zoonk/core/library/exams/record-choice-options";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { type ResearchAnalytics } from "../_utils/research-analytics";
import { publishWithExamWords } from "../publish-exam-words";

async function findChoiceOptionsStep({
  analytics,
  examBlueprintId,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
}) {
  "use step";

  const lookup = await findChoiceOptionsLookup({ examBlueprintId });

  if (!lookup) {
    return;
  }

  const { data } = await findChoiceOptions({
    ...lookup,
    analytics,
    today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
  });

  return {
    board: data.board,
    edition: data.edition,
    examBlueprintId,
    options: data.options,
    source: data.source,
  };
}

async function saveChoiceOptionsStep(input: Parameters<typeof recordChoiceOptions>[0]) {
  "use step";
  return checkedExamPublication(() => recordChoiceOptions(input));
}

export async function lookUpChoiceOptionsStep(
  request: Parameters<typeof findChoiceOptionsStep>[0],
) {
  const finding = await findChoiceOptionsStep(request);

  if (finding) {
    await publishWithExamWords(
      (deferred) => saveChoiceOptionsStep({ ...finding, deferred }),
      request.analytics,
      "later",
    );
  }
}
