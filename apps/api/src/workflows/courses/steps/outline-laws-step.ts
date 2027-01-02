import { nameSkillLaws } from "@zoonk/core/library/curriculum/outline-laws";

export async function nameSkillLawsStep(input: Parameters<typeof nameSkillLaws>[0]) {
  "use step";
  return nameSkillLaws(input);
}
