import { formatCast } from "../_utils/cast";
import { formatLocalContext } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { type ContentStage } from "../_utils/stage";

/**
 * The `TARGET_LANGUAGE`, `LOCAL_CONTEXT` and `CAST` lines of an item prompt. A language goal's
 * questions happen where its taught variety is spoken, while their setup still addresses the
 * learner in `language`, so another language's register stays out.
 */
export function formatItemSetting({
  country,
  language,
  seed,
  stage,
  targetLanguage,
}: {
  country: string | null;
  language: string;
  seed: string;
  /** The age of a school's students, whose everyday life is their own. */
  stage?: ContentStage | null;
  targetLanguage?: string | null;
}): string {
  const place = targetLanguage
    ? { country: null, language: targetLanguage }
    : { country, language };

  const targetLanguageLine = targetLanguage
    ? `    TARGET_LANGUAGE: ${getPromptLanguageName({ language: targetLanguage, userLanguage: language })}\n`
    : "";

  return `${targetLanguageLine}${formatLocalContext({ ...place, register: place.language === language, shared: !targetLanguage, stage })}
    ${formatCast({ ...place, seed })}`;
}
