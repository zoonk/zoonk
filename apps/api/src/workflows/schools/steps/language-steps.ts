import {
  type LanguageBand,
  storeSchoolLanguageBand,
  writeSchoolLanguageBand,
} from "@zoonk/core/library/curriculum/school-language-outline";

export async function writeSchoolBandStep(input: LanguageBand) {
  "use step";
  return writeSchoolLanguageBand(input);
}
export async function storeSchoolBandStep(input: Parameters<typeof storeSchoolLanguageBand>[0]) {
  "use step";
  return storeSchoolLanguageBand(input);
}
