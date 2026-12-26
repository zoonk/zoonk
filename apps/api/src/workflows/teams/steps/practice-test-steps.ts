import { answerTrainee, markTraineeLine, speakAsTrainee } from "@zoonk/core/practice/test-lines";
import { planSituationTest, saveSituationTest } from "@zoonk/core/practice/test-situation";

export async function planSituationTestStep(input: Parameters<typeof planSituationTest>[0]) {
  "use step";
  return planSituationTest(input);
}

export async function speakAsTraineeStep(input: Parameters<typeof speakAsTrainee>[0]) {
  "use step";
  return speakAsTrainee(input);
}

export async function markTraineeLineStep(input: Parameters<typeof markTraineeLine>[0]) {
  "use step";
  return markTraineeLine(input);
}

export async function answerTraineeStep(input: Parameters<typeof answerTrainee>[0]) {
  "use step";
  return answerTrainee(input);
}

export async function saveSituationTestStep(input: Parameters<typeof saveSituationTest>[0]) {
  "use step";
  return saveSituationTest(input);
}
