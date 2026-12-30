import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { withoutShortVowels } from "@zoonk/utils/script-signs";
import { NO_SPACE_SCRIPT, splitEdgePunctuation, trimPunctuation } from "@zoonk/utils/string";
import { fillBlankSentence } from "../../../player/contracts/check-answer";
import { listChatTurns } from "./lesson-chats";
import { type WordingParams } from "./phrase-meanings";
import { computesRomanization } from "./romanization";
import { type RomanizedLine, alignLine } from "./tile-romanizations";

/** A mark there is a tone, which tells two readings apart: "hǎo" and "hào", "maa" and "máa". */
const WRITES_TONES = new Set(["lo", "my", "th", "yue", "zh"]);

const NOT_SOUND = /[^\p{L}\p{M}\p{N}]|\p{Lm}/gu;

/**
 * What the ways to write one word's sound share: "arigatou" and "arigatō", "shukran" and "šukran",
 * "al-salama" and "as-salāma". It tells readings of the same word apart ("ḥāluka", "ḥāluki"), never
 * two words.
 */
function toSound({ language, reading }: { language: string; reading: string }): string {
  const letters = reading.toLowerCase().normalize("NFD").replaceAll(NOT_SOUND, "");

  return WRITES_TONES.has(getBaseLanguage(language))
    ? letters
    : letters
        // "sh" and "š" are one sound, never "s": Hebrew writes both with one letter.
        .replaceAll(/s(?:h|\u030C)/gu, "ʃ")
        .replaceAll(/\p{M}/gu, "")
        .replaceAll(/(?<=[dgkt])h/gu, "")
        .replace(/^a(?=(?<sun>[dnrstzʃ])\k<sun>)./u, "al")
        .replaceAll("o", "u")
        .replaceAll("e", "i")
        .replaceAll(/(?<vowel>[aiu])\k<vowel>/gu, "$<vowel>");
}

/** Every word of a beginner's line stands apart, the one after a comma too. */
const UNSPACED_MARK = /[、。，！？](?=[\p{L}\p{N}])/gu;

function toParts(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}

/** A comma inside a run of words makes it two phrases. */
function isOnePhrase(parts: readonly string[]): boolean {
  return parts.every((part, index) => {
    const { after, before } = splitEdgePunctuation(part);
    return (index === 0 || !before) && (index === parts.length - 1 || !after);
  });
}

type Cuts = {
  shown: ReadonlyMap<string, readonly string[]>;
  toKey: (parts: readonly string[]) => string;
};

/** The longest phrase that starts the parts and was first cut into more words, or fewer. */
function findShown({ parts, cuts }: { parts: readonly string[]; cuts: Cuts }) {
  return parts
    .map((_, index) => parts.slice(0, index + 1))
    .toReversed()
    .filter((run) => isOnePhrase(run))
    .map((run) => ({ run, shown: cuts.shown.get(cuts.toKey(run)) }))
    .find(({ run, shown }) => shown && shown.length !== run.length);
}

function withMarksOf({ run, shown }: { run: readonly string[]; shown: readonly string[] }) {
  const { before } = splitEdgePunctuation(run[0] ?? "");
  const { after } = splitEdgePunctuation(run.at(-1) ?? "");
  return toParts(`${before}${shown.join(" ")}${after}`);
}

function cutAsShown(parts: readonly string[], cuts: Cuts): string[] {
  const [first, ...rest] = parts;

  if (first === undefined) {
    return [];
  }

  const found = findShown({ cuts, parts });

  return found?.shown
    ? [
        ...withMarksOf({ run: found.run, shown: found.shown }),
        ...cutAsShown(parts.slice(found.run.length), cuts),
      ]
    : [first, ...cutAsShown(rest, cuts)];
}

type SpellingParams = WordingParams & {
  /** The words earlier chapters taught. */
  known?: readonly { romanization: string | null; word: string }[];
};

/** Every romanized line in the order the course showed it. */
function listShown({ content, known = [], place }: SpellingParams): RomanizedLine[] {
  return [
    ...known.map(({ romanization, word }) => ({ line: word, romanization })),
    ...(place.chapterWording ?? []).map(({ text, ...line }) => ({ ...line, line: text })),
    ...content.words.map(({ word, ...card }) => ({ ...card, line: word })),
    ...content.sentences.map(({ sentence, ...line }) => ({ ...line, line: sentence })),
    ...listChatTurns(content).flatMap(({ reply, them }) => [
      { line: them.text, romanization: them.romanization },
      { line: reply.sentence, romanization: reply.romanization },
    ]),
  ];
}

function toFirst<TValue>(entries: readonly (readonly [string, TValue])[]): Map<string, TValue> {
  return new Map(entries.toReversed());
}

function readSpellings(params: SpellingParams) {
  const { content, known = [], place } = params;
  const language = place.targetLanguage;
  // Each word's by itself: "o onegai" has a particle that "onegai" doesn't.
  const toKey = (parts: readonly string[]) =>
    parts.map((reading) => toSound({ language, reading })).join("");

  // Arabic writes one mark before or after its letter ("شكرًا", "شكراً"), and the sound tells the rest.
  const wordKey = (word: string, reading: string) =>
    `${withoutShortVowels(word)}|${toKey([reading])}`;

  const taught = new Set([
    ...known.map(({ word }) => word),
    ...(place.chapterWords ?? []),
    ...content.words.map(({ word }) => word),
  ]);

  const lines = listShown(params);

  const cards = lines
    .filter(({ line }) => taught.has(line))
    .map(({ line, romanization }) => ({
      reading: toParts(trimPunctuation((romanization ?? "").toLowerCase())),
      words: toParts(trimPunctuation(line)),
    }))
    .filter(({ reading, words }) => isOnePhrase(words) && words.length === reading.length);

  const words: Cuts = {
    shown: toFirst(cards.map((card) => [card.words.join(""), card.words] as const)),
    toKey: (parts) => trimPunctuation(parts.join("")),
  };

  const isSpaced = readStageRules(place).picksWrongOptions;

  const text = (written: string) =>
    isSpaced && NO_SPACE_SCRIPT.test(written)
      ? cutAsShown(toParts(written.replaceAll(UNSPACED_MARK, "$& ")), words).join(" ")
      : written;

  const toCut = ({ line, romanization }: { line: string; romanization: string }) => {
    const letters = toParts(line).join("");
    const inLine = cards.filter((card) => letters.includes(card.words.join("")));

    const shown = toFirst(inLine.map((card) => [toKey(card.reading), card.reading] as const));

    return cutAsShown(toParts(romanization.toLowerCase()), { shown, toKey }).join(" ");
  };

  const sounds = toFirst(
    lines.flatMap(({ line, romanization }) =>
      (
        alignLine({
          line: text(line),
          romanization: romanization && toCut({ line, romanization }),
        }) ?? []
      ).map(([word, reading]) => [wordKey(word, reading), reading] as const),
    ),
  );

  const readWord = ({ part, word }: { part: string; word: string }) => {
    const { after, before, word: said } = splitEdgePunctuation(part);
    return before + (sounds.get(wordKey(word, said)) ?? said) + after;
  };

  return function spell(written: { romanization: string | null; text: string }) {
    const line = text(written.text);
    const cut = written.romanization && toCut({ line, romanization: written.romanization });
    const parts = toParts(cut ?? "");
    const aligned = alignLine({ line, romanization: cut }) ?? [];

    return {
      romanization:
        parts.length === aligned.length
          ? parts
              .map((part, index) => readWord({ part, word: aligned[index]?.[0] ?? "" }))
              .join(" ")
          : cut,
      text: line,
    };
  };
}

type Spell = ReturnType<typeof readSpellings>;

function spellSentence<TLine extends { romanization: string | null; sentence: string }>(
  line: TLine,
  spell: Spell,
): TLine {
  const { romanization, text } = spell({ romanization: line.romanization, text: line.sentence });
  return { ...line, romanization, sentence: text };
}

function spellChat(chat: LanguageLessonContent["conversation"], spell: Spell) {
  return (
    chat && {
      ...chat,
      turns: chat.turns.map((turn) => ({
        ...turn,
        reply: spellSentence(turn.reply, spell),
        them: { ...turn.them, ...spell(turn.them) },
      })),
    }
  );
}

function spellTip(tip: LanguageLessonContent["tip"], spell: Spell): LanguageLessonContent["tip"] {
  return (
    tip && {
      ...tip,
      steps: tip.steps.map((step) => {
        const spelled = spellSentence(step, spell);
        // The underlined part is cut from the sentence as it was written.
        const keeps = step.marks.every((mark) => spelled.sentence.includes(mark));
        return keeps ? spelled : { ...step, romanization: spelled.romanization };
      }),
    }
  );
}

/**
 * A learner who can't read the script knows a word by its letters, so each has one spelling in a
 * course, the first it was shown with: no capitals, and the same spaces and long vowels.
 */
export function withOneSpelling({ content, known, place }: SpellingParams): LanguageLessonContent {
  if (!readStageRules(place).romanizeLines || computesRomanization(place.targetLanguage)) {
    return content;
  }

  const spell = readSpellings({ content, known, place });
  const toText = (text: string) => spell({ romanization: null, text }).text;

  return {
    ...content,
    answer: spellChat(content.answer ?? null, spell),
    conversation: spellChat(content.conversation, spell),
    keyLine: content.keyLine && toText(content.keyLine),
    keyLines: content.keyLines?.map((item) => ({ ...item, line: toText(item.line) })),
    practice: content.practice.map((item) => ({
      ...item,
      romanization: spell({
        romanization: item.romanization ?? null,
        text: fillBlankSentence(item.template, [item.answer]),
      }).romanization,
    })),
    secondConversation: spellChat(content.secondConversation ?? null, spell),
    sentences: content.sentences.map((sentence) => spellSentence(sentence, spell)),
    tip: spellTip(content.tip, spell),
    words: content.words.map((card) => {
      const { romanization, text } = spell({ romanization: card.romanization, text: card.word });
      return { ...card, romanization, word: text };
    }),
  };
}
