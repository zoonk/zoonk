import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { isJsonObject } from "@zoonk/utils/json";
import { toPlainLine } from "@zoonk/utils/text-repairs";

type LegacyExample = { sentence: string; translation: string };

function isLegacyTip(
  tip: unknown,
): tip is { examples: LegacyExample[]; text: string; title: string } {
  return isJsonObject(tip) && Array.isArray(tip.examples) && typeof tip.text === "string";
}

/**
 * Runs saved before tips became steps wrote the tip as one paragraph with examples: it reads as the
 * paragraph over its first example, then one step per other example, so those runs score and render
 * with everything they wrote, without being generated again.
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

  const lesson = parsed as LanguageLessonContent;
  const { tip } = parsed;

  if (!isLegacyTip(tip)) {
    return lesson;
  }

  const steps = tip.examples.map((example, index) => ({
    ...example,
    marks: [],
    mistake: null,
    romanization: null,
    text: index === 0 ? toPlainLine(tip.text) : `Example ${index + 1}`,
  }));

  return { ...lesson, tip: { steps, title: toPlainLine(tip.title) } };
}
