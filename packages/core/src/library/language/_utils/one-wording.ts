import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { capitalizeFirst, splitEdgePunctuation, trimPunctuation } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { type Wording, joinCardWords } from "./join-card-words";
import { listChatTurns } from "./lesson-chats";
import { getLineReadingKey, listMarkedWords } from "./line-readings";
import {
  NOTE,
  type WordingParams,
  hasMeaning,
  hasOneWording,
  listMeanings,
} from "./phrase-meanings";
import { QUESTION, splitPhrases } from "./shown-forms";
import { lineReadingKey } from "./word-reading";

type Conversation = LanguageLessonContent["conversation"];

/**
 * The same for "Bye, Marko" and "Marko, bye", never for a question and the line that repeats it.
 */
function toLineKey(text: string): string {
  return [...splitPhrases(text).toSorted(), QUESTION.test(text) ? "?" : ""].join("|");
}

function isSameOrder(one: string, other: string): boolean {
  return splitPhrases(one).join("|") === splitPhrases(other).join("|");
}

function withCaseOf({ text, written }: { text: string; written: string }): string {
  const [first = ""] = written;
  return first === first.toLowerCase() ? text : capitalizeFirst(text);
}

function listWritten(content: LanguageLessonContent): Wording[] {
  const replies = listChatTurns(content).map(({ reply }) => reply);

  return [
    ...content.words.map(({ romanization, translation, word }) => ({
      romanization,
      text: word,
      translation,
    })),
    ...[...content.sentences, ...replies].map(({ sentence, ...line }) => ({
      explanation: line.explanation,
      romanization: line.romanization,
      text: sentence,
      translation: line.translation,
    })),
  ];
}

type OneWordingParams = WordingParams & {
  /** The words the chapter's earlier lessons taught, as they read there. */
  known?: readonly { readingKey: string; word: string }[];
};

/** "Marko, bye" reads as "bye, Marko" does. */
function toReadWords(romanization: string): string {
  return lineReadingKey(romanization).split(/[ :]/u).toSorted().join(" ");
}

/** Each line by what it says, worded as the chapter, or else this lesson, first showed it. */
function readFirstWordings({ content, known, place }: OneWordingParams) {
  const language = place.targetLanguage;
  const manyRead = listMarkedWords({ cards: content.words, known, language });
  const cards = listCardWords({ content, place });

  const all = [...(place.chapterWording ?? []), ...listWritten(content)].map((line) =>
    joinCardWords({ cards, line }),
  );

  const meanings = new Map<string, string>();
  const lines = new Map<string, Wording>();
  const readings = new Map<string, string>();

  for (const wording of all) {
    const key = toLineKey(wording.text);

    for (const { text, translation } of NOTE.test(wording.translation)
      ? []
      : listMeanings(wording)) {
      const said = toLineKey(text);
      meanings.set(said, meanings.get(said) ?? translation);
    }

    if (wording.romanization) {
      readings.set(wording.text, readings.get(wording.text) ?? wording.romanization);
    }

    // A card is written as a piece of a line, so only a line says how one is written.
    if (!lines.has(key) && wording.explanation !== undefined) {
      lines.set(key, wording);
    }
  }

  return function toFirstWording(written: Wording): Wording {
    const line = joinCardWords({ cards, line: written });
    const key = toLineKey(line.text);
    const shown = lines.get(key);
    const shownReading = shown?.romanization ?? readings.get(line.text);

    // "ma shlomkha?" isn't the "ma shlomekh?" the chapter showed, though both are spelled alike.
    const isAnotherReading =
      getLineReadingKey({
        language,
        line: line.text,
        manyRead,
        romanization: line.romanization ?? null,
      }) !== "" && toReadWords(shownReading ?? "") !== toReadWords(line.romanization ?? "");

    const first = isAnotherReading ? undefined : shown;
    const meaning = meanings.get(key);
    const flips = first !== undefined && !isSameOrder(first.text, line.text);

    return {
      explanation: flips ? first.explanation : line.explanation,
      romanization: isAnotherReading
        ? line.romanization
        : (first?.romanization ?? readings.get(line.text) ?? line.romanization),
      text: first?.text ?? line.text,
      translation: meaning
        ? withCaseOf({ text: meaning, written: line.translation })
        : line.translation,
    };
  };
}

type FirstWording = (line: Wording) => Wording;

function listCardWords({ content, place }: WordingParams): Set<string> {
  return new Set(
    [...(place.chapterWords ?? []), ...content.words.map(({ word }) => word)]
      .flatMap((phrase) => phrase.split(" "))
      .map((word) => trimPunctuation(word)),
  );
}

function rewordSentence<
  TSentence extends {
    explanation: string;
    romanization: string | null;
    sentence: string;
    translation: string;
  },
>(sentence: TSentence, toFirst: FirstWording): TSentence {
  const { explanation, text, ...first } = toFirst({ ...sentence, text: sentence.sentence });

  return {
    ...sentence,
    ...first,
    explanation: explanation ?? sentence.explanation,
    sentence: text,
  };
}

function rewordChat(chat: Conversation, toFirst: FirstWording): Conversation {
  return (
    chat && {
      ...chat,
      turns: chat.turns.map((turn) => {
        const { romanization, text } = toFirst(turn.them);

        // Their meaning stays theirs: "obrigado" where the learner says "obrigada".
        return {
          ...turn,
          reply: rewordSentence(turn.reply, toFirst),
          them: { ...turn.them, romanization, text },
        };
      }),
    }
  );
}

function rewordTip(
  tip: LanguageLessonContent["tip"],
  toFirst: FirstWording,
): LanguageLessonContent["tip"] {
  return (
    tip && {
      ...tip,
      steps: tip.steps.map((step) => {
        const { romanization, text, translation } = toFirst({ ...step, text: step.sentence });

        // The underlined part and the mistake above it are cut from the sentence as it was written.
        const keeps = !step.mistake && step.marks.every((mark) => text.includes(mark));

        return keeps
          ? { ...step, romanization, sentence: text, translation }
          : { ...step, translation };
      }),
    }
  );
}

function rewordWriting(
  writing: LanguageLessonContent["writing"],
  toFirst: FirstWording,
): LanguageLessonContent["writing"] {
  const [answer, ...others] = writing?.answers ?? [];

  if (!writing || answer === undefined) {
    return writing;
  }

  const first = toFirst({ romanization: null, text: answer, translation: writing.prompt });

  return isSameOrder(first.text, answer)
    ? { ...writing, prompt: first.translation }
    : {
        ...writing,
        answers: [first.text, ...others],
        prompt: first.translation,
        romanization: first.romanization,
      };
}

function splitRespelling(respelling: string): string[] {
  return respelling.split(/\s+/u).filter((part) => splitEdgePunctuation(part).word);
}

/** Each word of a phrase with its part of the respelling, when the two have as many. */
function readRespellings({ respelling, text }: { respelling: string; text: string }) {
  const words = text.split(/\s+/u).map((word) => normalizeDistractorKey(word));
  const parts = splitRespelling(respelling);

  return words.length === parts.length
    ? words.map((word, index) => ({ part: parts[index] ?? "", word }))
    : [];
}

/**
 * "Ich" is spelled the same in "ich heiße" and "ich verstehe nicht", as the first card spelled it.
 */
function rewordPronunciations({ content, place }: WordingParams): LanguageLessonContent["words"] {
  const shown = new Map<string, string>();

  const learn = ({ respelling, text }: { respelling: string; text: string }) => {
    for (const { part, word } of readRespellings({ respelling, text })) {
      shown.set(word, shown.get(word) ?? splitEdgePunctuation(part).word);
    }
  };

  for (const { pronunciation, text } of place.chapterWording ?? []) {
    learn({ respelling: pronunciation ?? "", text });
  }

  return content.words.map((card) => {
    // A word read another way in this meaning says so with its own reading.
    if (card.readingIpa) {
      return card;
    }

    const parts = readRespellings({ respelling: card.pronunciation ?? "", text: card.word });

    const pronunciation = parts.map(({ part, word }) => {
      const first = shown.get(word);
      const { after, before, word: written } = splitEdgePunctuation(part);

      // Stress moves with the phrase: the "sam" of "ja sam" is weaker than one that ends it.
      return first === undefined || isSameText(first, written) ? part : before + first + after;
    });

    const spelled = parts.length > 0 ? pronunciation.join(" ") : card.pronunciation;
    learn({ respelling: spelled ?? "", text: card.word });
    return { ...card, pronunciation: spelled };
  });
}

/**
 * A phrase that comes back in a chapter is the one the learner met: its meaning, how its sound is
 * written and the order of its words. A line shown before takes all of it from there, whatever the
 * writer sent.
 */
export function withOneWording({ content, known, place }: OneWordingParams): LanguageLessonContent {
  if (!hasOneWording(place)) {
    return content;
  }

  const toFirst = readFirstWordings({ content, known, place });
  const toLine = (text: string) => toFirst({ romanization: null, text, translation: "" }).text;

  return {
    ...content,
    answer: rewordChat(content.answer ?? null, toFirst),
    conversation: rewordChat(content.conversation, toFirst),
    keyLine: content.keyLine && toLine(content.keyLine),
    keyLines: content.keyLines?.map((item) => ({ ...item, line: toLine(item.line) })),
    secondConversation: rewordChat(content.secondConversation ?? null, toFirst),
    sentences: uniqueBy(
      content.sentences.map((sentence, index) => {
        const reworded = rewordSentence(sentence, toFirst);

        // A scene's first and last lines are the other person's, in the words they use to the learner.
        const isTheirs = place.scene && index !== 1;
        const same = hasMeaning({ meaning: reworded.translation, text: sentence.translation });

        return isTheirs && same ? { ...reworded, translation: sentence.translation } : reworded;
      }),
      ({ sentence }) => normalizeDistractorKey(sentence),
    ),
    tip: rewordTip(content.tip, toFirst),
    words: rewordPronunciations({ content, place }),
    writing: rewordWriting(content.writing, toFirst),
  };
}
