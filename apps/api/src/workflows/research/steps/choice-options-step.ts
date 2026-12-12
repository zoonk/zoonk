import { recordChoiceOptions } from "@zoonk/core/library/exams/record-choice-options";
import { researchChoiceOptions } from "@zoonk/core/library/exams/research-choice-options";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import { publishWithExamWords } from "../publish-exam-words";

async function findChoiceOptionsStep(input: Parameters<typeof researchChoiceOptions>[0]) {
  "use step";
  return researchChoiceOptions(input);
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
