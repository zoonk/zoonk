import { type GoalKind } from "@zoonk/db";
import { buildSkillIdentityKey, normalizeIdentityText } from "@zoonk/utils/identity-key";
import { contentIdentityKey, getContentCountryScope } from "../content-country";
import { type CurriculumScope } from "../curriculum/curriculum-scope";

export function getWarmUpKey({
  audience,
  country,
  language,
  generalGoal,
  goalId,
  kind,
  ownerId,
  targetLanguage,
}: Pick<
  CurriculumScope,
  "audience" | "country" | "generalGoal" | "language" | "ownerId" | "targetLanguage"
> & { goalId?: string; kind: GoalKind }): string | null {
  if (kind === "explain") {
    return null;
  }

  if (ownerId) {
    return goalId
      ? contentIdentityKey({
          audience,
          country: getContentCountryScope({ country, language }),
          key: `private:${goalId}`,
        })
      : null;
  }

  if (!generalGoal || !normalizeIdentityText(generalGoal)) {
    return null;
  }

  return contentIdentityKey({
    audience,
    country: getContentCountryScope({ country, language }),
    key: `${kind}:${buildSkillIdentityKey({ name: generalGoal, targetLanguage })}`,
  });
}
