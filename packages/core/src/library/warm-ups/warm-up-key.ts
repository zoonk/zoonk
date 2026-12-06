import { type GoalKind } from "@zoonk/db";
import { buildSkillIdentityKey, normalizeIdentityText } from "@zoonk/utils/identity-key";
import { contentIdentityKey, getContentCountryScope } from "../content-country";
import { type CurriculumScope } from "../curriculum/curriculum-scope";

export function getWarmUpKey({
  audience,
  country,
  language,
  generalGoal,
  kind,
  ownerId,
  targetLanguage,
}: Pick<
  CurriculumScope,
  "audience" | "country" | "generalGoal" | "language" | "ownerId" | "targetLanguage"
> & { kind: GoalKind }): string | null {
  if (ownerId || !generalGoal || !normalizeIdentityText(generalGoal) || kind === "explain") {
    return null;
  }

  return contentIdentityKey({
    audience,
    country: getContentCountryScope({ country, language }),
    key: `${kind}:${buildSkillIdentityKey({ name: generalGoal, targetLanguage })}`,
  });
}
