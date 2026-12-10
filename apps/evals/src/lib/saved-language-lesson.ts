import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { isJsonObject } from "@zoonk/utils/json";

type LegacyExample = { sentence: string; translation: string };

function isLegacyTip(
  tip: unknown,
): tip is { examples: LegacyExample[]; text: string; title: string } {
  return isJsonObject(tip) && Array.isArray(tip.examples) && typeof tip.text === "string";
}

/**
 * A language lesson saved by an eval run. Runs saved before tips became steps wrote the tip as one
 * paragraph with examples: it reads as one step, the paragraph over its first example, so those
 * runs score and render without being generated again.
 */
export function parseSavedLanguageLesson(output: string): LanguageLessonContent | null {
  let parsed: unknown;

  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }

  if (!isJsonObject(parsed)) {
    return null;
  }

  const lesson = parsed as unknown as LanguageLessonContent;
  const { tip } = parsed;

  if (!isLegacyTip(tip)) {
    return lesson;
  }

  const [example] = tip.examples;

  const steps = example
    ? [{ ...example, marks: [], mistake: null, romanization: null, text: tip.text }]
    : [];

  return { ...lesson, tip: { steps, title: tip.title } };
}
