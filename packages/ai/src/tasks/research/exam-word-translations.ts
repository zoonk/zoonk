import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { getScript } from "@zoonk/utils/languages";
import { groupingMark, joinDigitGroups } from "@zoonk/utils/localized-number";
import { ITEM_NUMBER } from "@zoonk/utils/string";

/** `asks` is what a written section asks, so a name that only numbers the section can say it. */
export type ExamWordLine = { kind: string; text: string; asks?: readonly string[] };

export type ExamWordOutput = { translations: { id: number; text: string }[] };

/** Sentences that state a number a candidate acts on, such as the score to pass. */
const NUMBER_KINDS = new Set(["award", "format", "gradingRule", "rule", "scoringNote"]);

/** Names the app tells an exam's parts apart by, so two of one kind can't read the same. */
const KEY_KINDS = new Map([
  ["choiceGroup", "choiceGroup"],
  ["group", "group"],
  ["part", "part"],
  ["section", "section"],
  ["subject", "subject"],
  ["writtenPart", "section"],
]);

const NUMBER_PATTERN = /\d+/gu;

function listNumbers(text: string): string[] {
  return text.match(NUMBER_PATTERN) ?? [];
}

/**
 * A whole number up to ten that a line may spell as a word ("двумя экспертами") and a translation
 * write as a digit, as Japanese and Korean count ("2人の採点者"). Never part of a decimal or a
 * larger number, so "27.5" for a line's "27" still adds a number.
 */
const COUNTED_WORD = /(?<![\d.,])(?:10|[1-9])(?![\d]|[.,]\d)/gu;

type NumberChanges = { added: string[]; lost: string[] };

function compareWrittenNumbers({
  line,
  translation,
}: {
  line: string;
  translation: string;
}): NumberChanges {
  const added = listNumbers(translation);

  const lost = listNumbers(line).filter((number) => {
    const index = added.indexOf(number);

    if (index === -1) {
      return true;
    }

    added.splice(index, 1);
    return false;
  });

  for (const counted of translation.match(COUNTED_WORD) ?? []) {
    const index = added.indexOf(counted);

    if (index !== -1) {
      added.splice(index, 1);
    }
  }

  return { added, lost };
}

/**
 * What a translation lost of a line's numbers, and what it added: each must be empty. A thousands
 * mark can come, go or change ("1600", "1.600", "1,600"), so each side is also read without its
 * own. Without the notice's language, its mark can be either.
 */
function compareNumbers({
  language,
  line,
  noticeLanguage,
  translation,
}: {
  language: string;
  line: string;
  noticeLanguage: string | null;
  translation: string;
}): NumberChanges {
  const asWritten = compareWrittenNumbers({ line, translation });

  const marks = noticeLanguage ? [groupingMark(noticeLanguage)] : [",", "."];
  const lines = [line, ...marks.map((mark) => joinDigitGroups({ mark, text: line }))];

  const translations = [
    translation,
    joinDigitGroups({ mark: groupingMark(language), text: translation }),
  ];

  const isSame = lines.some((lineText) =>
    translations.some((translationText) => {
      const { added, lost } = compareWrittenNumbers({
        line: lineText,
        translation: translationText,
      });

      return added.length === 0 && lost.length === 0;
    }),
  );

  return isSame ? { added: [], lost: [] } : asWritten;
}

/** Writing systems as `Intl.Locale` names them, spelled as the Unicode scripts in them. */
const SCRIPT_SETS: Record<string, readonly string[]> = {
  Hans: ["Hani"],
  Hant: ["Hani"],
  Jpan: ["Hani", "Hira", "Kana"],
  Kore: ["Hang", "Hani"],
};

/** Latin is allowed everywhere for acronyms and codes (ENEM, DELE B2); Common covers marks like ー. */
function listScripts(language: string | null): string[] {
  if (!language) {
    return [];
  }

  const script = getScript(language);
  return [...(SCRIPT_SETS[script] ?? [script])];
}

/**
 * Formulas name quantities with Greek and Cyrillic letters in every language: a lone one («А/В», Fл,
 * Ф, ν) or a pair of Greek letters (ΔΦ/Δt, 4πε₀) is a symbol, and a longer run is a word.
 */
const SYMBOL = /^(?:[\p{Script=Greek}\p{Script=Cyrillic}]|\p{Script=Greek}{2})$/u;

function readsInScripts({ scripts, text }: { scripts: readonly string[]; text: string }): boolean {
  const scriptClass = ["Latn", "Zyyy", "Zinh", ...scripts]
    .map((script) => `\\p{Script=${script}}`)
    .join("");

  const foreign = new RegExp(`(?:(?![${scriptClass}])\\p{L})+`, "gu");

  return (text.match(foreign) ?? []).every((run) => SYMBOL.test(run));
}

/** A line with words in it, not an acronym or a code, which reads the same in no two languages. */
function isOrdinary(text: string): boolean {
  return /\p{L}/u.test(text) && !/^[\p{Lu}\d\s.-]+$/u.test(text);
}

const sameText = (first: string, second: string) =>
  cleanTranslation(first).toLowerCase() === cleanTranslation(second).toLowerCase();

type WordedLine = ExamWordLine & { number: number; translation: string };

function findWordedLineProblems({
  language,
  lines,
  noticeLanguage,
  testedLanguage,
}: {
  language: string;
  lines: readonly WordedLine[];
  noticeLanguage: string | null;
  testedLanguage: string | null;
}): string[] {
  const scripts = [...listScripts(language), ...listScripts(testedLanguage)];
  const ordinary = lines.filter((line) => line.kind !== "examName" && isOrdinary(line.text));

  const copied =
    ordinary.length >= 3 &&
    ordinary.filter((line) => sameText(line.text, line.translation)).length > ordinary.length / 2;

  return [
    ...lines.flatMap(({ kind, number, text, translation }) => {
      const { added, lost } = NUMBER_KINDS.has(kind)
        ? compareNumbers({ language, line: text, noticeLanguage, translation })
        : { added: [], lost: [] };

      return [
        ...(lost.length > 0 ? [`Line ${number} loses a number`] : []),
        ...(added.length > 0 ? [`Line ${number} adds a number`] : []),
        ...(readsInScripts({ scripts, text: translation })
          ? []
          : [`Line ${number} isn't in the learner's language`]),
      ];
    }),
    ...(copied ? ["Most ordinary lines came back unchanged"] : []),
  ];
}

/**
 * What makes an exam's wording unusable whoever wrote it: a rule whose numbers changed, letters of
 * an alphabet the learner's language doesn't use (beyond Latin acronyms, a formula's symbols and,
 * on a certificate, the tested language's official words), or a batch copied back unchanged. Lines
 * are named by their position in `lines`, never by text: a notice read from a learner's own files
 * is private.
 */
export function findExamWordingProblems({
  language,
  lines,
  noticeLanguage = null,
  testedLanguage = null,
}: {
  /** The app language the wording is for. */
  language: string;
  /** The language and country the notice is written for, which say how it groups thousands. */
  noticeLanguage?: string | null;
  lines: readonly (ExamWordLine & { translation: string })[];
  /** The language a language certificate tests; null for any other exam. */
  testedLanguage?: string | null;
}): string[] {
  return findWordedLineProblems({
    language,
    lines: lines.map((line, index) => ({ ...line, number: index + 1 })),
    noticeLanguage,
    testedLanguage,
  });
}

/** A topic's syllabus number ("3.2.3 ") is how a learner finds it in the codifier, so it stays. */
function keepItemNumber({ line, translation }: { line: ExamWordLine; translation: string }) {
  const itemNumber = line.kind === "topic" ? ITEM_NUMBER.exec(line.text)?.[0].trim() : undefined;

  return itemNumber && translation && !translation.includes(itemNumber)
    ? `${itemNumber} ${translation}`
    : translation;
}

function cleanTranslation(text: string): string {
  return replaceEmDashes(text.trim()).replaceAll(/\s+/gu, " ");
}

function findLineProblem({
  number,
  written,
}: {
  number: number;
  written: readonly string[];
}): string | null {
  const [translation, ...repeats] = written;

  if (translation === undefined) {
    return `Line ${number} has no translation`;
  }

  if (repeats.length > 0) {
    return `Line ${number} is translated more than once`;
  }

  return translation ? null : `Line ${number} has an empty translation`;
}

type ReadLine = { line: ExamWordLine; number: number; translation: string | undefined };

function findSharedNames(read: readonly ReadLine[]): string[] {
  const named = read.filter(({ line, translation }) => KEY_KINDS.has(line.kind) && translation);

  const groups = Map.groupBy(
    named,
    ({ line, translation }) => `${KEY_KINDS.get(line.kind)}:${translation?.toLowerCase()}`,
  );

  return [...groups.values()].flatMap(([first, second]) =>
    first && second ? [`Lines ${first.number} and ${second.number} read the same`] : [],
  );
}

/**
 * What the answer gives each line, with what code can repair repaired, and what makes it unusable:
 * a line with no wording, with two, two names made one, or what `findExamWordingProblems` refuses.
 * A problem names lines by number, never by text: a notice read from a learner's own files is
 * private.
 */
export function readExamWordTranslations({
  language,
  lines,
  noticeLanguage = null,
  output,
  testedLanguage = null,
}: {
  language: string;
  lines: readonly ExamWordLine[];
  noticeLanguage?: string | null;
  output: ExamWordOutput;
  testedLanguage?: string | null;
}): { problems: string[]; words: Record<string, string> } {
  const byId = Map.groupBy(output.translations, (entry) => entry.id);
  const unknown = [...byId.keys()].filter((id) => id < 1 || id > lines.length);

  const read = lines.map((line, index) => {
    const number = index + 1;

    const written = (byId.get(number) ?? []).map((entry) =>
      keepItemNumber({ line, translation: cleanTranslation(entry.text) }),
    );

    return { line, number, problem: findLineProblem({ number, written }), translation: written[0] };
  });

  const worded = read.flatMap(({ line, number, problem, translation }) =>
    !problem && translation ? [{ ...line, number, translation }] : [],
  );

  return {
    problems: [
      ...read.flatMap(({ problem }) => problem ?? []),
      ...findWordedLineProblems({ language, lines: worded, noticeLanguage, testedLanguage }),
      ...unknown.map((id) => `Translation ${id} matches no line`),
      ...findSharedNames(read),
    ],
    words: Object.fromEntries(
      read.flatMap(({ line, translation }) => (translation ? [[line.text, translation]] : [])),
    ),
  };
}

const flat = (text: string) => text.replaceAll(/\s+/gu, " ");

/** `LINES` as the prompt reads them: `number. [kind] text`, then what a written section asks. */
export function formatExamWordLines(lines: readonly ExamWordLine[]): string {
  return lines
    .map(({ asks = [], kind, text }, index) => {
      const note = asks.length > 0 ? ` (asks: ${asks.map((task) => flat(task)).join("; ")})` : "";
      return `${index + 1}. [${kind}] ${flat(text)}${note}`;
    })
    .join("\n");
}
