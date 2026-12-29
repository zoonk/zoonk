import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameLanguage } from "@zoonk/utils/languages";
import { segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import { isSameText } from "./grammar-tip";
import { type ChapterForms, listNames, listUnshownForms } from "./shown-forms";
import { countBeginnerTiles, listUnalignedLines } from "./tile-romanizations";
import { usesWord } from "./word-uses";

type FootingParams = { content: LanguageLessonContent; inputs: ChapterForms & LanguageLessonPlace };

export type UnshownLine = { forms: string[]; line: string };

const CHATS = ["answer", "conversation", "secondConversation"] as const;

function listTurns(content: LanguageLessonContent) {
  return CHATS.flatMap((name) => content[name]?.turns ?? []);
}

function listReplies(content: LanguageLessonContent): string[] {
  return listTurns(content).map(({ reply }) => reply.sentence);
}

function listTipLines({ tip }: LanguageLessonContent): string[] {
  return tip?.steps.map(({ sentence }) => sentence) ?? [];
}

/** A scene opens and breaks on a line the learner only hears; every other line may be built. */
function listBuiltSentences({ content, inputs }: FootingParams): string[] {
  const lines = content.sentences.map(({ sentence }) => sentence);
  return inputs.scene ? lines.slice(1, 2) : lines;
}

/** The lines a learner builds from tiles, says or writes. */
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

/** The lines the learner makes with each new word: builds, answers, says, writes or completes. */
function listMadeLines(content: LanguageLessonContent): string[] {
  return [
    ...content.sentences.map(({ sentence }) => sentence),
    ...listReplies(content),
    ...content.practice.map(({ answer, template }) => template.replace("[BLANK]", answer)),
    ...(content.rewrites ?? []).flatMap(({ answers }) => answers.slice(0, 1)),
    ...(content.writing?.answers.slice(0, 1) ?? []),
  ];
}

/** A word in no line the learner makes is one they only looked at, and forget. */
export function listUnusedWordProblems(content: LanguageLessonContent): string[] {
  const lines = listMadeLines(content);
  const names = listNames(content);

  return content.words
    .filter(({ word }) => !lines.some((line) => usesWord({ line, names, word })))
    .map(
      ({ word }) =>
        `“${word}” is taught and then in no line the learner builds, answers, says or writes. Fix: use it in at least two of them, or teach a word the lines do use in its place.`,
    );
}

/**
 * A newcomer's chapter is about two people, each with one name that stays as it's written: a form
 * that changes when somebody's called is one they'd meet before the name itself.
 */
export function listNameProblems({ content, inputs }: FootingParams): string[] {
  const { firstLesson, chapterLines = [] } = inputs;
  const { forms = [], learner, other } = content.names ?? {};

  if (!firstLesson) {
    return [];
  }

  const people = [learner, other].flatMap((name) => name ?? []);

  const changed = forms.filter((form) => !people.some((name) => form.startsWith(name)));

  const strangers = people.filter(
    (name) => chapterLines.length > 0 && !chapterLines.some((line) => line.includes(name)),
  );

  return [
    ...changed.map(
      (form) =>
        `“${form}” is neither of the lesson's two names as they're written. Fix: use only the learner's name and the other person's, both names that keep their form when somebody calls them, in every field that has one.`,
    ),
    ...strangers.map(
      (name) =>
        `“${name}” is nobody the chapter's earlier lessons showed. Fix: the learner and the other person keep the names \`CHAPTER_LINES\` gives them, in every field that has one.`,
    ),
  ];
}

const MOST_CUE_WORDS = 12;

/** A cue that takes longer to read than its reply takes to build is a puzzle. */
export function listLongCueProblems(content: LanguageLessonContent): string[] {
  return listTurns(content)
    .filter(({ cue }) => segmentLearnerWords(cue).length > MOST_CUE_WORDS)
    .map(
      ({ cue, reply }) =>
        `The cue “${cue}” is long. Fix: say what to say in about eight words, and leave out of “${reply.sentence}” what the cue doesn't ask for.`,
    );
}

const FEWEST_LINES = 2;

/** What the writer is asked for once: new words in more than one line, and the last lesson's back. */
export function listThinWordProblems({ content, inputs }: FootingParams): string[] {
  const names = listNames(content);
  const made = listMadeLines(content);
  const met = [...made, ...listTurns(content).map(({ them }) => them.text)];

  const thin = content.words
    .map(({ word }) => ({
      lines: made.filter((line) => usesWord({ line, names, word })).length,
      word,
    }))
    .filter(({ lines }) => lines > 0 && lines < FEWEST_LINES)
    .map(
      ({ word }) =>
        `The learner builds, answers, says or writes “${word}” only once. Fix: put it in another line or reply where people would say it.`,
    );

  const gone = (inputs.lastWords ?? []).filter(
    (word) => !met.some((line) => usesWord({ line, names, word })),
  );

  // One may have no place in this scene: nobody gives their name again to someone they met yesterday.
  return gone.length > 1
    ? [
        ...thin,
        `Nothing in this lesson brings back “${gone.join("”, “")}”, from the lesson before it. Fix: use the ones that have a natural place in this scene, in a line, a reply or what the other person says, and never add a turn only for them.`,
      ]
    : thin;
}

/** Lines longer than a learner holds in their head. The writer is asked for shorter ones once. */
export function listLongLineProblems(params: FootingParams): string[] {
  const { maxTiles } = readStageRules(params.inputs);

  return [...new Set([...listBuiltSentences(params), ...listReplies(params.content)])]
    .filter((line) => segmentWords(line).length > maxTiles)
    .map(
      (line) =>
        `“${line}” has ${segmentWords(line).length} words, and a line to build or say here has at most ${maxTiles}. Fix: say it in fewer, or split the thought over two turns.`,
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
