import { recordChoiceOptions } from "@zoonk/core/library/exams/record-choice-options";
import { researchChoiceOptions } from "@zoonk/core/library/exams/research-choice-options";

async function findChoiceOptionsStep(input: Parameters<typeof researchChoiceOptions>[0]) {
  "use step";
  return researchChoiceOptions(input);
}

async function saveChoiceOptionsStep(input: Parameters<typeof recordChoiceOptions>[0]) {
  "use step";
  await recordChoiceOptions(input);
}

export async function lookUpChoiceOptionsStep(
  request: Parameters<typeof findChoiceOptionsStep>[0],
) {
  const finding = await findChoiceOptionsStep(request);

  if (finding) {
    await saveChoiceOptionsStep(finding);
  }
}
