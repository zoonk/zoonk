import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { isSameLanguage } from "@zoonk/utils/languages";
import { type ChapterForms } from "./shown-forms";

export type WordingParams = {
  content: LanguageLessonContent;
  place: ChapterForms & LanguageLessonPlace;
};

const CHATS = ["answer", "conversation", "secondConversation"] as const;

export function listChatTurns(content: LanguageLessonContent) {
  return CHATS.flatMap((name) => content[name]?.turns ?? []);
}

export function hasOneWording(place: LanguageLessonPlace): boolean {
  return readStageRules(place).picksWrongOptions && !isSameLanguage(place);
}

/** A meaning with a note on it ("Oi (formal)") reads as that note inside a line. */
export const NOTE = /\([^)]*\)/u;

/** "Obrigado" and "obrigada", "o senhor" and "a senhora": one meaning, said by or to someone else. */
function isSameWord(one: string, other: string): boolean {
  const [short = "", long = ""] = [one, other].toSorted((a, b) => a.length - b.length);
  const stem = long.slice(0, -1);

  return (
    one === other || short === stem || (short.length === long.length && short.startsWith(stem))
  );
}

export function toTokens(text: string): string[] {
  return text
    .split(/\s+/u)
    .map((word) => normalizeDistractorKey(word))
    .filter(Boolean);
}

export function hasMeaning({ meaning, text }: { meaning: string; text: string }): boolean {
  const said = toTokens(text);
  const words = toTokens(meaning);

  return said.some((_, start) =>
    words.every((word, index) => isSameWord(said[start + index] ?? "", word)),
  );
}

const SENTENCE_END = /(?<=[.!?。！？؟])\s+/u;

const FULL_STOP = /[.。]$/u;

type Meaning = { text: string; translation: string };

/** Knowing "Gut, danke. Und Ihnen?" is knowing what "Gut, danke" means too. */
export function listMeanings({ text, translation }: Meaning): Meaning[] {
  const parts = text.split(SENTENCE_END);
  const meanings = translation.split(SENTENCE_END);

  return parts.length > 1 && parts.length === meanings.length
    ? [
        { text, translation },
        ...parts.map((part, index) => ({
          text: part.replace(FULL_STOP, ""),
          translation: (meanings[index] ?? "").replace(FULL_STOP, ""),
        })),
      ]
    : [{ text, translation }];
}
