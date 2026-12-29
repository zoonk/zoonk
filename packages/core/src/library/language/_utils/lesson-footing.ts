import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { getLearnerName } from "@zoonk/ai/tasks/language/learner-names";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { isSameLanguage, isWrittenInLatin, usesNonLatinScript } from "@zoonk/utils/languages";
import { segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import { usesWord } from "../../../language/words/find-words";
import { isLineToWrite } from "../../../language/words/line-recall";
import { isSameText } from "./grammar-tip";
import { listChatTurns } from "./lesson-chats";
import { type ChapterForms, listNames, listUnshownForms, splitPhrases } from "./shown-forms";
import { countBeginnerTiles, countTiles, listUnalignedLines } from "./tile-romanizations";

type FootingParams = { content: LanguageLessonContent; inputs: ChapterForms & LanguageLessonPlace };

export type UnshownLine = { forms: string[]; line: string };

function listReplies(content: LanguageLessonContent): string[] {
  return listChatTurns(content).map(({ reply }) => reply.sentence);
}

function listTipLines({ tip }: LanguageLessonContent): string[] {
  return tip?.steps.map(({ sentence }) => sentence) ?? [];
}

/** A scene opens and breaks on a line the learner only hears; every other line may be built. */
function listBuiltSentences({ content, inputs }: FootingParams): string[] {
  const lines = content.sentences.map(({ sentence }) => sentence);
  return inputs.scene ? lines.slice(1, 2) : lines;
}

function listOwnLines(params: FootingParams): string[] {
  const { content } = params;

  return [
    ...listBuiltSentences(params),
    ...listReplies(content),
    ...content.practice.map(({ answer }) => answer),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];
}

/**
 * Every line a complete beginner builds, says, writes or has to understand. What the other person
 * says in a chat isn't one: the cue asks for the reply, and the line's meaning is a tap away.
 */
function listEveryLine(content: LanguageLessonContent): string[] {
  return [
    ...content.sentences.map(({ sentence }) => sentence),
    ...listTipLines(content),
    ...(content.moments ?? []).map(({ answer }) => answer),
    ...listReplies(content),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];
}

/**
 * The lines that ask a beginner for a form nothing has shown them. Every line of a course's first
 * lessons counts; later in the band, only what the learner builds, says or writes, where a tip's
 * sentences have shown their forms by then. Above that, nothing is checked.
 */
export function listUnshownLines(params: FootingParams): UnshownLine[] {
  const { content, inputs } = params;
  const { picksWrongOptions, stage } = readStageRules(inputs);
  const { chapterLines = [], chapterWords = [] } = inputs;

  if (!picksWrongOptions) {
    return [];
  }

  const isFirst = stage === "first";

  const shown = [
    ...content.words.map(({ word }) => word),
    ...chapterWords,
    ...chapterLines,
    ...(isFirst ? [] : listTipLines(content)),
  ];

  return [...new Set(isFirst ? listEveryLine(content) : listOwnLines(params))].flatMap((line) => {
    const forms = listUnshownForms({ line, names: listNames(content), shown });
    return forms.length > 0 ? [{ forms, line }] : [];
  });
}

/** The lines the learner makes that can bring a word back: a blank asks only for what fills it. */
function listMadeLines(content: LanguageLessonContent): string[] {
  const written = [
    ...(content.rewrites ?? []).flatMap(({ answers }) => answers.slice(0, 1)),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];

  return [
    ...content.sentences.map(({ sentence }) => sentence),
    ...listReplies(content),
    ...content.practice.map(({ answer }) => answer),
    ...written.filter((line) => isLineToWrite(line)),
  ];
}

/** A word in no line the learner makes is one they only looked at, and nothing brings it back. */
export function listUnusedWordProblems({ content, inputs }: FootingParams): string[] {
  const lines = listMadeLines(content);
  const language = inputs.targetLanguage;

  return content.words
    .filter(({ word }) => !lines.some((line) => usesWord({ language, line, word })))
    .map(
      ({ word }) =>
        `“${word}” is taught and then, in that form, in no short line the learner builds, answers, says or writes. Fix: use it exactly as it's taught in at least two of them, or teach the form or the word the lines do use in its place.`,
    );
}

/** "Hello, Ana" calls somebody Ana; "Hello, I'm Ana" doesn't. */
function callsByName({ line, name }: { line: string; name: string }): boolean {
  const phrases = splitPhrases(line);
  return phrases.length > 1 && splitPhrases(name).some((called) => phrases.includes(called));
}

/**
 * The learner is one person in the whole course, whichever chapter was written first, so a lesson
 * that calls them something else, or somebody else by their name, is never published.
 */
export function listLearnerNameProblems({ content, inputs }: FootingParams): string[] {
  const name = getLearnerName(inputs.targetLanguage);
  const { learner, other } = content.names ?? {};

  if (!name) {
    return [];
  }

  return [
    learner &&
      learner !== name &&
      `The learner is “${learner}” here, and “${name}” in the rest of their course. Fix: call them “${name}” in every field that has their name.`,
    other === name &&
      `The other person is called “${name}”, which is the learner's own name in the whole course. Fix: give the other person another name in every field that has it.`,
  ].filter((problem) => typeof problem === "string");
}

/**
 * A newcomer's chapter is about two people, each with one name that stays as it's written: a form
 * that changes when somebody's called is one they'd meet before the name itself.
 */
export function listNameProblems({ content, inputs }: FootingParams): string[] {
  const { chapterLines = [], firstLesson, theirLines = [] } = inputs;
  const shownLines = [...chapterLines, ...theirLines];
  const { forms = [], learner, other } = content.names ?? {};

  if (!firstLesson) {
    return [];
  }

  const people = [learner, other].flatMap((name) => name ?? []);

  const changed = forms.filter((form) => !people.some((name) => form.startsWith(name)));

  const strangers = people.filter(
    (name) =>
      shownLines.length > 0 &&
      name !== getLearnerName(inputs.targetLanguage) &&
      !shownLines.some((line) => line.includes(name)),
  );

  // From the second lesson on, the learner says their own name only the way the chapter introduced them.
  const introductions = chapterLines.filter((line) => learner && line.includes(learner));

  const called = [...listBuiltSentences({ content, inputs }), ...listReplies(content)].filter(
    (line) =>
      learner &&
      line.includes(learner) &&
      (callsByName({ line, name: learner }) ||
        (introductions.length > 0 &&
          !introductions.some((shown) =>
            normalizeDistractorKey(line).includes(normalizeDistractorKey(shown)),
          ))),
  );

  return [
    ...called.map(
      (line) =>
        `The learner says “${line}”, and “${learner}” is the learner. Fix: say it to the other person, by their name or without one.`,
    ),
    ...changed.map(
      (form) =>
        `“${form}” is neither of the lesson's two names as they're written. Fix: use only the learner's name and the other person's, both names that keep their form when somebody calls them, in every field that has one.`,
    ),
    ...strangers.map(
      (name) =>
        `“${name}” is nobody the chapter's earlier lessons showed. Fix: the learner and the other person keep the names \`CHAPTER_LINES\` and \`THEIR_LINES\` give them, in every field that has one.`,
    ),
  ];
}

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
  const shown = [...taught, ...chapterWords, ...chapterLines, ...theirLines];

  return splitPhrases(line).filter(
    (phrase) => listUnshownForms({ line: phrase, names: listNames(content), shown }).length > 0,
  );
}

/** What the other person says in one turn, when it's more than a newcomer takes in. */
export function listTheirLongLineProblems({ content, inputs }: FootingParams): string[] {
  const { maxTheirWords } = readStageRules(inputs);

  if (maxTheirWords === null) {
    return [];
  }

  return [...new Set(listChatTurns(content).map(({ them }) => them.text))]
    .filter(
      (line) =>
        countTiles(line) > maxTheirWords || listNewPhrases({ content, inputs, line }).length > 1,
    )
    .map(
      (line) =>
        `The other person says “${line}”, which is too much for a newcomer to read. Fix: say it in at most ${maxTheirWords} words, with one short phrase nobody taught at most, such as “I have to go. Goodbye, Ana”.`,
    );
}

/**
 * Lines longer than a learner holds in their head, but for one they've made before. The writer is
 * asked for shorter ones once.
 */
export function listLongLineProblems(params: FootingParams): string[] {
  const { maxTiles } = readStageRules(params.inputs);
  const { chapterLines = [] } = params.inputs;

  return [...new Set([...listBuiltSentences(params), ...listReplies(params.content)])]
    .filter(
      (line) =>
        countTiles(line) > maxTiles && !chapterLines.some((shown) => isSameText(shown, line)),
    )
    .map(
      (line) =>
        `“${line}” has ${countTiles(line)} words, and a line to build or say here has at most ${maxTiles}. Fix: say it in fewer, or split the thought over two turns.`,
    );
}

function listShortBuilds({ content, inputs }: FootingParams): string[] {
  const split = isSameLanguage(inputs) ? segmentWords : segmentLearnerWords;

  // A line on its own is built or heard, whichever has something to put together.
  // What a scene's other person says is only heard, so a greeting alone is enough.
  const banks = [
    ...(inputs.scene ? content.sentences.slice(1, 2) : content.sentences).map(
      ({ sentence, translation }) => ({
        line: sentence,
        tiles: Math.max(countBeginnerTiles(sentence), split(translation).length),
      }),
    ),
    ...listReplies(content).map((line) => ({ line, tiles: countBeginnerTiles(line) })),
  ];

  return banks
    .filter(({ tiles }) => tiles < 2)
    .map(
      ({ line }) =>
        `“${line}” is built from a single tile, so there's nothing to build. Fix: use a line with at least two words, such as one with somebody's name.`,
    );
}

function listMissingParts({ content, inputs }: FootingParams): string[] {
  const { scene, writes } = readStageRules(inputs);
  const [written] = content.writing?.answers ?? [];
  const lines = [...content.sentences.map(({ sentence }) => sentence), ...listReplies(content)];

  return [
    !scene &&
      !content.moments?.length &&
      "No moment asks which phrase to say. Fix: write one whose answer is a phrase the lesson teaches.",
    !content.conversation &&
      "The lesson has no conversation. Fix: write one with two turns, taken from its lines.",
    writes &&
      !(written && lines.some((line) => isSameText(line, written))) &&
      `The writing asks for “${written ?? ""}”, which the learner hasn't built. Fix: ask for one of \`sentences\` or a reply, word for word.`,
  ].filter((problem) => typeof problem === "string");
}

/**
 * Until the learner reads the script, a word with no romanization under it is one they can't read.
 */
export function listRomanizationProblems({ content, inputs }: FootingParams): string[] {
  const { picksWrongOptions, romanizeLines } = readStageRules(inputs);

  return picksWrongOptions && romanizeLines
    ? listUnalignedLines(content).map(
        ({ line, romanization }) =>
          `“${line}” and its romanization “${romanization ?? ""}” don't have the same number of words, so its tiles can't be read. Fix: write one romanized word for each word of the line, both separated by single spaces.`,
      )
    : [];
}

/** What the learner reads in their own language, where no reading sits under a quoted word. */
function listLearnerTexts(content: LanguageLessonContent): string[] {
  const turns = listChatTurns(content);

  return [
    content.description,
    ...content.words.flatMap(({ note, tip, translation, use }) => [note, tip, translation, use]),
    ...content.sentences.map(({ explanation }) => explanation),
    ...turns.flatMap(({ cue, reply }) => [cue, reply.explanation]),
    ...(content.tip ? [content.tip.title, ...content.tip.steps.map(({ text }) => text)] : []),
    ...(content.moments ?? []).flatMap(({ feedback, moment }) => [feedback, moment]),
    ...content.practice.flatMap(({ feedback, question }) => [feedback, question]),
    ...(content.keyLines ?? []).map(({ use }) => use),
  ].flatMap((text) => text ?? []);
}

/** A sign of a script the learner can't read yet, quoted in a note or an explanation. */
export function listBareSignProblems({ content, inputs }: FootingParams): string[] {
  const { picksWrongOptions, romanizeLines } = readStageRules(inputs);

  if (!picksWrongOptions || !romanizeLines || usesNonLatinScript(inputs.learnerLanguage)) {
    return [];
  }

  return [...new Set(listLearnerTexts(content))]
    .filter((text) => !isWrittenInLatin(text))
    .map(
      (text) =>
        `“${text}” has a word in a script the learner can't read yet, with nothing that says how it sounds. Fix: write that word by its romanization there.`,
    );
}

/**
 * What keeps someone who has never met the language from doing every step of one of a course's
 * first lessons, for its writer to fix. Such a lesson is never published.
 */
export function listFirstLessonProblems(params: FootingParams): string[] {
  if (readStageRules(params.inputs).stage !== "first") {
    return [];
  }

  return [
    ...listUnshownLines(params).map(
      ({ forms, line }) =>
        `“${line}” uses “${forms.join("”, “")}”, which no phrase of this lesson or its chapter shows. Fix: take it out of the line, or teach a phrase that has it exactly as written, in every field that uses it.`,
    ),
    ...listShortBuilds(params),
    ...listMissingParts(params),
  ];
}
