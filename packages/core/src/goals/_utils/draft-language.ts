import { type GoalKind } from "@zoonk/db";
import { isLanguageRegion, splitTargetLanguage } from "@zoonk/utils/language-regions";
import { type ReadingScript, isReadingScriptOf } from "@zoonk/utils/reading-script";

type DraftLanguage = {
  kind: GoalKind;
  readingScript?: ReadingScript;
  targetLanguage?: string;
  targetRegion?: string;
};

export function isDraftRegion({ kind, targetLanguage, targetRegion }: DraftLanguage): boolean {
  if (kind !== "language" || !targetLanguage || !targetRegion) {
    return false;
  }

  const written = new Intl.Locale(targetLanguage).region;
  const { targetLanguage: language } = splitTargetLanguage(targetLanguage);

  return (
    (!written || written === targetRegion) && isLanguageRegion({ language, region: targetRegion })
  );
}

export function withTargetRegion<Draft extends DraftLanguage>(goal: Draft): Draft {
  if (!goal.targetLanguage) {
    return goal;
  }

  const { readingScript, targetLanguage, targetRegion } = splitTargetLanguage(goal.targetLanguage);
  const region = goal.targetRegion ?? (goal.kind === "language" ? targetRegion : null);
  const script = goal.readingScript ?? (goal.kind === "language" ? readingScript : null);

  return {
    ...goal,
    targetLanguage,
    ...(region && { targetRegion: region }),
    ...(script && { readingScript: script }),
  };
}

export function isDraftReadingScript({
  kind,
  readingScript,
  targetLanguage,
}: DraftLanguage): boolean {
  if (kind !== "language" || !targetLanguage || !readingScript) {
    return false;
  }

  const { readingScript: written, targetLanguage: language } = splitTargetLanguage(targetLanguage);
  return (!written || written === readingScript) && isReadingScriptOf(language, readingScript);
}
