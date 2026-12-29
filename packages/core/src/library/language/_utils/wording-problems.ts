import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { listChatTurns } from "./lesson-chats";
import {
  NOTE,
  type WordingParams,
  hasMeaning,
  hasOneWording,
  listMeanings,
  toTokens,
} from "./phrase-meanings";
import { listNames, splitPhrases } from "./shown-forms";

type Phrase = { run: string[]; text: string; translation: string };

/**
 * The phrases a line has whole, the longest first, so "thanks" isn't read apart from "fine,
 * thanks".
 */
function listPhrasesIn({ line, phrases }: { line: string; phrases: readonly Phrase[] }): Phrase[] {
  const tokens = toTokens(line);

  return phrases.filter(({ run }) => {
    const at = tokens.findIndex((_, start) =>
      run.every((token, index) => tokens[start + index] === token),
    );

    if (at !== -1) {
      tokens.splice(at, run.length, "");
    }

    return at !== -1;
  });
}

type TranslatedLine = {
  /**
   * The other person says more than what was taught, so a phrase counts only where it stands alone.
   */
  apart: boolean;
  text: string;
  translation: string;
};

function listTranslatedLines(content: LanguageLessonContent): TranslatedLine[] {
  const turns = listChatTurns(content);
  const replies = turns.map(({ reply }) => reply);

  return uniqueBy(
    [
      ...[...content.sentences, ...replies, ...(content.tip?.steps ?? [])].map(
        ({ sentence, translation }) => ({ apart: false, text: sentence, translation }),
      ),
      ...turns.map(({ them }) => ({ ...them, apart: true })),
    ],
    ({ text, translation }) => `${text}|${translation}`,
  );
}

function standsApart({ line, phrase }: { line: string; phrase: string }): boolean {
  const parts = splitPhrases(line);
  return splitPhrases(phrase).every((part) => parts.includes(part));
}

/** A card that means what an earlier one does, for the writer to spend on something new. */
export function listTaughtAgainProblems({ content, place }: WordingParams): string[] {
  const earlier = new Map(
    (place.chapterWording ?? [])
      .filter(({ text }) => place.chapterWords?.includes(text))
      .map(({ text, translation }) => [toTokens(translation).join(" "), text]),
  );

  return hasOneWording(place)
    ? content.words.flatMap(({ translation, word }) => {
        const known = earlier.get(toTokens(translation).join(" "));

        return known
          ? `“${word}” is a new card for “${translation}”, which the learner already says as “${known}”. Fix: say “${known}” in its place, and teach something they can't say yet or nothing. When the two aren't the same thing, the card's meaning says what tells them apart.`
          : [];
      })
    : [];
}

/**
 * Lines whose translation gives a taught phrase another meaning than its card, for the writer to
 * settle.
 */
export function listWordingProblems({ content, place }: WordingParams): string[] {
  if (!hasOneWording(place)) {
    return [];
  }

  const names = listNames(content);

  const earlier = (place.chapterWording ?? []).filter(({ text }) =>
    place.chapterWords?.includes(text),
  );

  // A card with a name in it ("さくらです") means something else of anybody else.
  const phrases = [...earlier, ...content.words.map((card) => ({ ...card, text: card.word }))]
    .filter(({ text }) => !names.some((name) => text.includes(name)))
    .flatMap((phrase) => listMeanings(phrase))
    .map(({ text, translation }) => ({
      run: toTokens(text),
      text,
      translation: translation.replace(NOTE, "").trim(),
    }))
    .filter(({ run, translation }) => run.length > 0 && translation)
    .toSorted((one, other) => other.run.length - one.run.length);

  return listTranslatedLines(content).flatMap(({ apart, text, translation }) =>
    listPhrasesIn({ line: text, phrases })
      .filter((phrase) => !apart || standsApart({ line: text, phrase: phrase.text }))
      .filter((phrase) => !hasMeaning({ meaning: phrase.translation, text: translation }))
      .map(
        (phrase) =>
          `“${text}” is translated as “${translation}”, and the learner knows “${phrase.text}” as “${phrase.translation}”. Fix: give it that meaning here too, word for word. When it can't mean that here, use another line.`,
      ),
  );
}
