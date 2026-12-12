import { getVarietyName } from "@zoonk/utils/language-regions";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../_utils/locale";

/**
 * Says the country a goal's flag shows, for screen readers. It goes after the goal's name, so a
 * control's name still starts with the words on screen.
 */
export function GoalCountryName({
  goal,
}: {
  goal: { targetLanguage: string | null; targetRegion: string | null };
}) {
  const t = useExtracted("goalSwitcher");
  const locale = useAppLocale();

  if (!goal.targetLanguage || !goal.targetRegion) {
    return null;
  }

  return (
    <span className="sr-only">
      {t({
        description:
          "Read by screen readers right after a goal's name. {variety} is the language and country the learner chose, such as “Spanish (Argentina)”.",
        message: ", {variety}",
        values: {
          variety: getVarietyName({
            language: goal.targetLanguage,
            region: goal.targetRegion,
            userLanguage: locale,
          }),
        },
      })}
    </span>
  );
}
