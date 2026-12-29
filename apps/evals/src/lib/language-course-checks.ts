import { type CourseLevel } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { usesAny } from "./words";

/** A chapter of a language course, or a skill of its graph: one situation. */
export type Situation = {
  /** Absent from a graph's skill, whose lessons aren't named yet. */
  lessonTexts?: string[];
  lessons: number;
  level: CourseLevel;
  name: string;
  text: string;
};

export type SituationCheck = { criterion: "order" | "shape" | "size"; problem: string | null };

const FIRST_MEETING_LESSONS = 5;
const BEGINNER_SIZE = { max: 6, min: 3 };
const LATER_SIZE = { max: 8, min: 4 };
const NEWCOMER_SITUATIONS = 3;

/** Words that make a title about the language itself, in the languages the cases read. */
const FORM_TERMS = [
  "accusative",
  "alphabet*",
  "article",
  "articles",
  "clitic*",
  "conditional*",
  "conjugat*",
  "consonant*",
  "dative",
  "declension*",
  "gender",
  "genitive",
  "grammar",
  "hiragana",
  "instrumental",
  "kanji",
  "kana",
  "katakana",
  "locative",
  "noun*",
  "particle*",
  "passive",
  "past tense",
  "plurals",
  "preposition*",
  "present tense",
  "pronoun*",
  "pronunciation",
  "script",
  "spelling",
  "subjunctive*",
  "tenses",
  "verb*",
  "vowel*",
  "word order",
  "acusativo",
  "alfabeto",
  "artigo definido",
  "artigos",
  "consoante*",
  "dativo",
  "genitivo",
  "gramatica*",
  "passiva",
  "preposic*",
  "pronome*",
  "pronuncia",
  "subjuntivo",
  "tempo verbal",
  "vogais",
  "vogal",
];

/** What waits for the fourth situation of a course from zero. */
const LATER_TERMS = [
  "address",
  "form",
  "numbers",
  "phone number*",
  "price*",
  "spell*",
  "street name*",
  "endereco*",
  "formulario*",
  "numero*",
  "preco*",
  "soletr*",
];

const quote = (names: readonly string[]) => names.map((name) => `"${name}"`).join(", ");

function toCheck(criterion: SituationCheck["criterion"], problem: string | false): SituationCheck {
  return { criterion, problem: problem || null };
}

function isOffSize({ lessons, level }: Situation): boolean {
  const size = level === "beginner" ? BEGINNER_SIZE : LATER_SIZE;
  return lessons < size.min || lessons > size.max;
}

function checkOpening(beginner: readonly Situation[]): SituationCheck[] {
  const [first] = beginner;

  const early = beginner
    .slice(0, NEWCOMER_SITUATIONS)
    .filter((situation) =>
      usesAny([situation.text, ...(situation.lessonTexts ?? [])].join(" "), LATER_TERMS),
    );

  return [
    toCheck(
      "order",
      first?.lessons !== FIRST_MEETING_LESSONS &&
        `The first situation has ${first?.lessons ?? 0} lessons; a first meeting has ${FIRST_MEETING_LESSONS}.`,
    ),
    toCheck(
      "order",
      early.length > 0 &&
        `Numbers, prices, addresses or spelling come in the first ${NEWCOMER_SITUATIONS} situations: ${quote(early.map(({ name }) => name))}.`,
    ),
  ];
}

/**
 * What code can tell of a language course's shape: every situation is something people do, in a size
 * a learner gets through, and a course from zero opens on a first meeting. `opens` is false when
 * another call already wrote that meeting.
 */
export function checkSituations({
  opens = true,
  situations,
}: {
  opens?: boolean;
  situations: readonly Situation[];
}): SituationCheck[] {
  const named = situations.flatMap(({ lessonTexts = [], name }) => [name, ...lessonTexts]);
  const forms = named.filter((text) => usesAny(text, FORM_TERMS));
  const offSize = situations.filter((situation) => isOffSize(situation));

  const repeated = [
    ...Map.groupBy(situations, ({ level, name }) => `${level}:${normalizeString(name)}`).values(),
  ].filter((group) => group.length > 1);

  return [
    toCheck(
      "shape",
      forms.length > 0 && `About the language's forms, not a situation: ${quote(forms)}.`,
    ),
    toCheck(
      "size",
      offSize.length > 0 &&
        `Outside the size of a situation: ${offSize.map(({ lessons, name }) => `"${name}" (${lessons})`).join(", ")}.`,
    ),
    toCheck(
      "shape",
      repeated.length > 0 &&
        `The same situation twice in a band: ${quote(repeated.flatMap(([first]) => first?.name ?? []))}.`,
    ),
    ...(opens ? checkOpening(situations.filter(({ level }) => level === "beginner")) : []),
  ];
}
