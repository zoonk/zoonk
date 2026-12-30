import "server-only";
import { buildChapterIdentityKey } from "@zoonk/utils/identity-key";
import { toNameKey } from "../products/product-keys";
import { type SavedOutlineChapter, saveOutlineChapter } from "./save-outline-chapter";

/**
 * Saves the chapter a language level opens on when nobody has written that level yet. There's
 * nothing in the course to match it or its lessons to, so the learner waiting for its first lesson
 * waits for no search. It keeps its usual name, by which a later outline finds it.
 */
export function saveLanguageOpening(
  input: Omit<Parameters<typeof saveOutlineChapter>[0], "keys">,
): Promise<SavedOutlineChapter> {
  const { chapter, courseId, level, scope } = input;
  const { targetLanguage } = scope;

  return saveOutlineChapter({
    ...input,
    keys: {
      chapter: buildChapterIdentityKey({ courseId, level, targetLanguage, title: chapter.title }),
      skill: (name) => `language-opening:${courseId}:${level}:${toNameKey(name)}`,
    },
  });
}
