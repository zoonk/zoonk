import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { toPlainLine } from "@zoonk/utils/text-repairs";

type LegacyExample = { sentence: string; translation: string };

function isLegacyTip(
  tip: unknown,
): tip is { examples: LegacyExample[]; text: string; title: string } {
  return isJsonObject(tip) && Array.isArray(tip.examples) && typeof tip.text === "string";
}

function parseJsonObject(output: string): JsonObject | null {
  try {
    const parsed: unknown = JSON.parse(output);
    return isJsonObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Runs saved before a conversation named its partner wrote the place instead (`scene`): it reads
 * as the partner, so those runs check and render as they were written.
 */
function withSavedPartner(content: JsonObject): JsonObject {
  const { conversation } = content;

  if (
    !isJsonObject(conversation) ||
    typeof conversation.partner === "string" ||
    typeof conversation.scene !== "string"
  ) {
    return content;
  }

  const { scene, ...rest } = conversation;
  return { ...content, conversation: { ...rest, partner: scene } };
}

/** A saved run's table and conversation, read as `parseSavedLanguageLesson` reads a lesson's. */
export function parseSavedLanguageActivities(output: string): LanguageLessonActivities | null {
  const parsed = parseJsonObject(output);
  return parsed && (withSavedPartner(parsed) as LanguageLessonActivities);
}

/**
 * Runs saved before tips became steps wrote the tip as one paragraph with examples: it reads as the
 * paragraph over its first example, then one step per other example, so those runs score and render
 * with everything they wrote, without being generated again.
 */
export function parseSavedLanguageLesson(output: string): LanguageLessonContent | null {
  const parsed = parseJsonObject(output);

  if (!parsed) {
    return null;
  }

  // Runs saved before the writer wrote the lesson's description have none.
  const lesson = { description: "", ...withSavedPartner(parsed) } as LanguageLessonContent;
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
