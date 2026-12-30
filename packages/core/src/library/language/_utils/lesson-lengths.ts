import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { segmentLearnerWords } from "@zoonk/utils/string";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { isSameText } from "./grammar-tip";
import { listChatTurns } from "./lesson-chats";
import { type FootingParams, listBuiltSentences, listReplies } from "./lesson-footing";
import { listNames, listUnshownForms, splitPhrases } from "./shown-forms";
import { countSpoken } from "./spoken-length";
import { countTiles } from "./tile-romanizations";

const MOST_CUE_WORDS = 12;

/** A cue that takes longer to read than its reply takes to build is a puzzle. */
export function listLongCueProblems(content: LanguageLessonContent): string[] {
  return listChatTurns(content)
    .filter(({ cue }) => segmentLearnerWords(cue).length > MOST_CUE_WORDS)
    .map(
      ({ cue, reply }) =>
        `The cue “${cue}” is long. Fix: say what to say in about eight words, and leave out of “${reply.sentence}” what the cue doesn't ask for.`,
    );
}

/**
 * The phrases of a line with a form nobody has shown, "I have to go" in "I have to go. Bye, Ana".
 */
function listNewPhrases({ content, inputs, line }: FootingParams & { line: string }): string[] {
  const { chapterLines = [], chapterWords = [], theirLines = [] } = inputs;
  const taught = content.words.map(({ word }) => word);
  const said = theirLines.map(({ text }) => text);
  const shown = [...taught, ...chapterWords, ...chapterLines, ...said];

  return splitPhrases(line).filter(
    (phrase) => listUnshownForms({ line: phrase, names: listNames(content), shown }).length > 0,
  );
}

type HeardLine = { romanization?: string | null; text: string };

/** Each phrase of a line with its part of the romanization, when the two split alike. */
function readPhraseSounds({ romanization, text }: HeardLine): Map<string, string> {
  const phrases = splitPhrases(text);
  const sounds = romanization ? splitPhrases(romanization) : [];

  return new Map(
    phrases.length === sounds.length
      ? phrases.map((phrase, index) => [phrase, sounds[index] ?? phrase])
      : [],
  );
}

/** What the other person says: their turns, and the lines that start and break a scene. */
function listTheirLines({ content, inputs }: FootingParams): HeardLine[] {
  const built = new Set(listBuiltSentences({ content, inputs }));

  return uniqueBy(
    [
      ...content.sentences
        .filter(({ sentence }) => !built.has(sentence))
        .map(({ romanization, sentence }) => ({ romanization, text: sentence })),
      ...listChatTurns(content).map(({ them }) => them),
    ],
    ({ text }) => text,
  );
}

/**
 * What the other person says in one turn, when it's more than a newcomer takes in: longer than a
 * line of their own, or with more in it that nobody taught than one short phrase.
 */
export function listTheirLongLineProblems({ content, inputs }: FootingParams): string[] {
  const { maxSpoken, maxTheirWords, stage } = readStageRules(inputs);

  if (maxTheirWords === null || maxSpoken === null) {
    return [];
  }

  const { line: maxLine, unit, untaught } = maxSpoken;

  function hasTooMuchNew({ romanization, text }: HeardLine): boolean {
    const phrases = listNewPhrases({ content, inputs, line: text });
    const said = readPhraseSounds({ romanization, text });

    return (
      phrases.length > 1 ||
      phrases.some((phrase) => countSpoken({ text: said.get(phrase) ?? phrase, unit }) > untaught)
    );
  }

  return listTheirLines({ content, inputs })
    .filter(
      (line) =>
        countTiles(line.text) > maxTheirWords ||
        countSpoken({ text: line.romanization ?? line.text, unit }) > maxLine ||
        (stage === "first" && hasTooMuchNew(line)),
    )
    .map(
      ({ text }) =>
        `The other person says “${text}”, which is too much for a newcomer to take in. Fix: say it in at most ${maxTheirWords} words and ${maxLine} ${unit}, with one phrase nobody taught at most, of ${untaught} ${unit} at most, such as “I have to go. Goodbye, Ana”, or only with phrases they know.`,
    );
}

/**
 * What a beginner can't say in one go, whatever its tiles: a phrase taught, a word in it or a line,
 * but for one they've made before. The writer is asked for shorter ones once.
 */
export function listHardToSayProblems({ content, inputs }: FootingParams): string[] {
  const { maxSpoken } = readStageRules(inputs);
  const { chapterLines = [] } = inputs;

  if (!maxSpoken) {
    return [];
  }

  const { unit } = maxSpoken;
  const fix = "Fix: say the shorter thing people there say as often, or leave a part of it out";

  const phrases = content.words.flatMap(({ romanization, word }) => {
    const said = romanization ?? word;
    const length = countSpoken({ text: said, unit });

    const long = said
      .split(/\s+/u)
      .find((part) => countSpoken({ text: part, unit }) > maxSpoken.word);

    if (length > maxSpoken.phrase) {
      return `“${word}” takes ${length} ${unit} to say, and a phrase to learn here at most ${maxSpoken.phrase}. ${fix}.`;
    }

    return long
      ? `“${word}” has the word “${long}”, too long for a beginner to remember: ${maxSpoken.word} ${unit} at most. ${fix}.`
      : [];
  });

  const built = new Set(listBuiltSentences({ content, inputs }));

  const lines = uniqueBy(
    [
      ...content.sentences.filter(({ sentence }) => built.has(sentence)),
      ...listChatTurns(content).map(({ reply }) => reply),
    ],
    ({ sentence }) => sentence,
  ).flatMap(({ romanization, sentence }) => {
    const length = countSpoken({ text: romanization ?? sentence, unit });

    return length > maxSpoken.line && !chapterLines.some((shown) => isSameText(shown, sentence))
      ? `“${sentence}” takes ${length} ${unit} to say, and a line here at most ${maxSpoken.line}. ${fix}.`
      : [];
  });

  return [...phrases, ...lines];
}

/** A line only heard, whose meaning is more to put together than the line itself. */
export function listLongMeaningProblems({ content, inputs }: FootingParams): string[] {
  const { maxMeaningTiles } = readStageRules(inputs);

  return maxMeaningTiles === null
    ? []
    : content.sentences
        .filter(({ translation }) => segmentLearnerWords(translation).length > maxMeaningTiles)
        .map(
          ({ sentence, translation }) =>
            `“${translation}” has ${segmentLearnerWords(translation).length} words to put together for “${sentence}”, and at most ${maxMeaningTiles} fit here. Fix: a shorter meaning that's as exact, or a shorter line.`,
        );
}

/**
 * Lines longer than a learner holds in their head, but for one they've made before. The writer is
 * asked for shorter ones once.
 */
export function listLongLineProblems(params: FootingParams): string[] {
  const { maxSaidWords, maxTiles, usesTiles } = readStageRules(params.inputs);
  const most = usesTiles ? maxTiles : maxSaidWords;
  const { chapterLines = [] } = params.inputs;

  return [...new Set([...listBuiltSentences(params), ...listReplies(params.content)])]
    .filter(
      (line) => countTiles(line) > most && !chapterLines.some((shown) => isSameText(shown, line)),
    )
    .map(
      (line) =>
        `“${line}” has ${countTiles(line)} words, and a line to build or say here has at most ${most}. Fix: say it in fewer, or split the thought over two turns.`,
    );
}
