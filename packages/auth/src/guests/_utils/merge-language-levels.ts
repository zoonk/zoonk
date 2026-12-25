import { sql, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows, takeGuestRow } from "./move-rows";

/**
 * A level can fall as well as rise, so the latest assessment wins whole, never the highest score.
 * Adding windows from different baselines could invent a level change. A skill the learner's answers
 * raised beats one that wasn't, since certificates count raised skills and must never lose one.
 */
export function mergeLanguageLevels(context: GuestLinkContext) {
  const { languageSkillLevels } = tables;

  return moveRows(context, {
    key: [languageSkillLevels.language, languageSkillLevels.skill],
    table: languageSkillLevels,
    update: sql`${takeGuestRow(languageSkillLevels)}
      WHERE (EXCLUDED.raised_at IS NOT NULL AND language_skill_levels.raised_at IS NULL)
        OR ((EXCLUDED.raised_at IS NULL) = (language_skill_levels.raised_at IS NULL)
          AND (EXCLUDED.updated_at > language_skill_levels.updated_at
            OR (EXCLUDED.updated_at = language_skill_levels.updated_at
              AND EXCLUDED.window_total > language_skill_levels.window_total)))`,
  });
}
