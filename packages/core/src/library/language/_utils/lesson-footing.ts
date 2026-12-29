import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameLanguage } from "@zoonk/utils/languages";
import { countWords, segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import { isSameText } from "./grammar-tip";
import { listSentenceUses } from "./sentence-uses";
import { type ChapterForms, listNames, listUnshownForms } from "./shown-forms";
import { listUnalignedLines } from "./tile-romanizations";

type FootingParams = { content: LanguageLessonContent; inputs: ChapterForms & LanguageLessonPlace };

export type UnshownLine = { forms: string[]; line: string };

const MIN_FIRST_WORDS = 3;

function listRepliesOf({ conversation }: LanguageLessonContent): string[] {
  return conversation?.turns.map(({ reply }) => reply.sentence) ?? [];
}

/** The lines a learner builds from tiles, says or writes. */
function listOwnLines({ content, inputs }: FootingParams): string[] {
  const { built, said } = listSentenceUses({ content, place: inputs });

  return [
    ...built.map(({ sentence }) => sentence),
    ...listRepliesOf(content),
    ...said.map(({ sentence }) => sentence),
    ...content.practice.map(({ answer }) => answer),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];
}

/** Every line a complete beginner meets: they can't understand a word nobody showed them either. */
function listEveryLine(content: LanguageLessonContent): string[] {
  return [
    ...content.sentences.map(({ sentence }) => sentence),
    ...content.tip.steps.map(({ sentence }) => sentence),
    ...(content.moments ?? []).map(({ answer }) => answer),
    ...(content.conversation?.turns.flatMap(({ reply, them }) => [them.text, reply.sentence]) ??
      []),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];
}

/**
 * The lines that ask a beginner for a form nothing has shown them. Every line of a course's first
 * lessons counts; later in the band, only what the learner builds, says or writes, where a tip's
 * sentences have shown their forms by then. Above that, nothing is checked.
 */
export function listUnshownLines({ content, inputs }: FootingParams): UnshownLine[] {
  const { picksWrongOptions, stage } = readStageRules(inputs);
  const { chapterLines = [], chapterWords = [] } = inputs;

  if (!picksWrongOptions) {
    return [];
  }

  const isFirst = stage === "first";
  const lines = isFirst ? listEveryLine(content) : listOwnLines({ content, inputs });

  const shown = [
    ...content.words.map(({ word }) => word),
    ...chapterWords,
    ...chapterLines,
    ...(isFirst ? [] : content.tip.steps.map(({ sentence }) => sentence)),
  ];

  return [...new Set(lines)].flatMap((line) => {
    const forms = listUnshownForms({ line, names: listNames(content), shown });
    return forms.length > 0 ? [{ forms, line }] : [];
  });
}

function listShortBuilds({ content, inputs }: FootingParams): string[] {
  const { built, heard } = listSentenceUses({ content, place: inputs });
  const sameLanguage = isSameLanguage(inputs);

  const banks = [
    ...built.map(({ sentence }) => ({ line: sentence, tiles: segmentWords(sentence) })),
    ...listRepliesOf(content).map((line) => ({ line, tiles: segmentWords(line) })),
    ...heard.map(({ sentence, translation }) => ({
      line: sentence,
      tiles: sameLanguage ? segmentWords(sentence) : segmentLearnerWords(translation),
    })),
  ];

  return banks
    .filter(({ tiles }) => tiles.length < 2)
    .map(
      ({ line }) =>
        `“${line}” is built from a single tile, so there's nothing to build. Fix: use a line with at least two words, in both languages when it's heard.`,
    );
}

function listMissingParts({ content, inputs }: FootingParams): string[] {
  const { builds, writes } = readStageRules(inputs);
  const { built, said } = listSentenceUses({ content, place: inputs });
  const [written] = content.writing?.answers ?? [];
  const builtLines = [...built.map(({ sentence }) => sentence), ...listRepliesOf(content)];

  return [
    content.words.length < MIN_FIRST_WORDS &&
      `The lesson teaches ${content.words.length} phrases. Fix: teach at least ${MIN_FIRST_WORDS}, none already in CHAPTER_WORDS.`,
    !content.moments?.length &&
      "No moment asks which phrase to say. Fix: write one whose answer is a phrase the lesson teaches.",
    said.length === 0 &&
      "The learner says nothing out loud. Fix: give a speakingPrompt to one line of at least two words.",
    inputs.firstLesson === 1 &&
      said.some(({ sentence }) => countWords(sentence) > 2) &&
      "The line to say out loud is too long for a first lesson. Fix: choose one with two words.",
    builds &&
      !content.conversation &&
      "The lesson has no conversation. Fix: write one with two turns, taken from its lines.",
    writes &&
      !(written && builtLines.some((line) => isSameText(line, written))) &&
      `The writing asks for “${written ?? ""}”, which the learner hasn't built. Fix: ask for one of the lines built from tiles, word for word.`,
  ].filter((problem) => typeof problem === "string");
}

/** Until the learner reads the script, a word with no romanization under it is one they can't read. */
export function listRomanizationProblems({ content, inputs }: FootingParams): string[] {
  const { picksWrongOptions, romanizeLines } = readStageRules(inputs);

  return picksWrongOptions && romanizeLines
    ? listUnalignedLines(content).map(
        ({ line, romanization }) =>
          `“${line}” and its romanization “${romanization ?? ""}” don't have the same number of words, so its tiles can't be read. Fix: write one romanized word for each word of the line, both separated by single spaces.`,
      )
    : [];
}

/**
 * What keeps someone who has never met the language from doing every step of one of a course's first
 * lessons, for its writer to fix. Such a lesson is never published.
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
