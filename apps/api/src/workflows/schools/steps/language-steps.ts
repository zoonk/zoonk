import {
  type LanguageBand,
  storeSchoolLanguageBand,
  writeSchoolLanguageBand,
} from "@zoonk/core/library/curriculum/school-language-outline";
import { listChaptersNear } from "@zoonk/core/schools/language/chapters-near";

export async function listChaptersNearStep(lessonId: string): Promise<string[]> {
  "use step";
  return listChaptersNear(lessonId);
}
export async function writeSchoolBandStep(input: LanguageBand) {
  "use step";
  return writeSchoolLanguageBand(input);
}
export async function storeSchoolBandStep(input: Parameters<typeof storeSchoolLanguageBand>[0]) {
  "use step";
  return storeSchoolLanguageBand(input);
}
