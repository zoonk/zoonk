import { findLetter, toLetterKey } from "../places/level-letters";
import { type Scale } from "../places/place-schema";
import { readName } from "../places/read-name";
import { getPassMark, isMarked, showMark, toNumber } from "../places/scale-values";
import { pickScale } from "./kind-scale";
import { type PaperFacts, type PaperStudent } from "./paper-facts";

const NOTHING = "–";
const HUNDRED = 100;

/** One printed report card, in the shape `@zoonk/print` draws. */
export type ReportCardContent = {
  columns: { isResult?: boolean; label: string }[];
  comments: { from: string; text: string }[];
  details: string[];
  facts: { label: string; value: string }[];
  note: string | null;
  rows: { label: string; values: string[] }[];
  signatures: string[];
  /** What each habit's letter stands for. */
  skillKey: { code: string; label: string }[];
  /** Where each official skill has a level: one table, with a heading for each subject. */
  skills: SkillGroup[];
  /** The terms its levels are of, in order. Empty with no skills. */
  skillColumns: string[];
  student: string;
};

type SkillGroup = { heading: string; rows: { label: string; values: string[] }[] };

type Subject = PaperStudent["subjects"][number];
type Term = PaperFacts["terms"][number];

/** A column of marks: what heads it and what each subject has in it. */
type Column = { isResult?: boolean; label: string; read: (subject: Subject) => string };

type Asked = {
  facts: PaperFacts;
  student: PaperStudent;
  /** Up to this term, or the whole year when it's null. */
  termKey: string | null;
};

type Sheet = Asked & {
  /** The terms this paper goes up to. */
  listed: Term[];
  name: (localized: Term["name"]) => string;
  shows: ReadonlySet<PaperFacts["template"]["shows"][number]>;
  /** The one it's about. Null for the whole year. */
  term: Term | null;
};

function sayMark({
  facts: { language },
  scale,
  value,
}: {
  facts: PaperFacts;
  scale: Scale | null;
  value: number | string | null;
}): { label: string; whole: string } {
  if (!isMarked(scale) || value === null) {
    return { label: NOTHING, whole: NOTHING };
  }

  const { label, number } = showMark({ language, scale, value: toNumber({ scale, value }) });
  return { label: label ?? NOTHING, whole: number ?? label ?? NOTHING };
}

function sayValue(
  { facts, student }: Sheet,
  value: number | null | undefined,
  /** The grade it was earned in, when it isn't the year's. */
  gradeKey?: string,
): { label: string; whole: string } {
  const scale = gradeKey === undefined ? student.scale : (facts.scales[gradeKey] ?? null);

  if (!isMarked(scale) || value === null || value === undefined) {
    return { label: NOTHING, whole: NOTHING };
  }

  const { label, number } = showMark({ language: facts.language, scale, value });
  return { label: label ?? NOTHING, whole: number ?? label ?? NOTHING };
}

/** The last thing there is of a subject among the terms listed. */
function findLatest<Value>(
  { listed }: Sheet,
  subject: Subject,
  read: (term: NonNullable<Subject["terms"][string]>) => Value | null,
): Value | null {
  return (
    listed
      .flatMap(({ key }) => {
        const term = subject.terms[key];
        return (term && read(term)) ?? [];
      })
      .at(-1) ?? null
  );
}

/** What stands for the subject on this paper: the term's result, or the year's, or the last one there is. */
function sayMain(sheet: Sheet, subject: Subject): { label: string; whole: string } {
  if (!sheet.term && subject.year !== null) {
    return sayValue(sheet, subject.year);
  }

  const term = sheet.term
    ? subject.terms[sheet.term.key]
    : findLatest(sheet, subject, (one) => (one.value === null ? null : one));

  return sayValue(sheet, term?.value, term?.gradeKey);
}

function isUpToTheEnd({ facts: { terms }, termKey }: Sheet): boolean {
  return termKey === null || termKey === terms.at(-1)?.key;
}

/** One column for each term, and the year's own result once there is one. */
function listTermColumns(sheet: Sheet): Column[] {
  const { facts, listed, name, student } = sheet;
  const hasYear = isUpToTheEnd(sheet) && student.subjects.some(({ year }) => year !== null);

  const year: Column = {
    isResult: true,
    label: facts.words.finalMark,
    read: (subject) => sayValue(sheet, subject.year).whole,
  };

  return [
    ...listed.map((term): Column => ({
      label: name(term.name),
      read: ({ terms }) => sayValue(sheet, terms[term.key]?.value, terms[term.key]?.gradeKey).whole,
    })),
    ...(hasYear ? [year] : []),
  ];
}

/** The mark alone, or its number and its letter where the place prints both. */
function listMarkColumns(sheet: Sheet): Column[] {
  const { facts, shows, student } = sheet;
  const { scale } = student;
  const read = (subject: Subject) => sayMain(sheet, subject);

  if (!shows.has("bands") || scale?.kind !== "number" || !scale.bands) {
    return [{ isResult: true, label: facts.words.mark, read: (subject) => read(subject).whole }];
  }

  return [
    {
      label: scale.max === HUNDRED ? "%" : `0–${scale.max}`,
      read: (subject) => read(subject).whole,
    },
    { isResult: true, label: facts.words.mark, read: (subject) => read(subject).label },
  ];
}

function hasOwnAbsences({ shows, student }: Sheet): boolean {
  return shows.has("absences") && student.subjects.some(({ absences }) => absences !== null);
}

function listColumns(sheet: Sheet): Column[] {
  const absences: Column = {
    label: sheet.facts.words.absences,
    read: (subject) => String(subject.absences ?? NOTHING),
  };

  return [
    ...(sheet.shows.has("terms") ? listTermColumns(sheet) : listMarkColumns(sheet)),
    ...(hasOwnAbsences(sheet) ? [absences] : []),
  ];
}

/** How the year ended, or what a subject added up to, is there to read. */
export function saysYear({ outcome, subjects }: PaperStudent): boolean {
  return outcome !== null || subjects.some(({ year }) => year !== null);
}

/** They repeat the grade, or have something more to do before the next one: news a person gives first. */
export function isHeldBack({ outcome }: Pick<PaperStudent, "outcome">): boolean {
  return outcome !== null && outcome !== "passed" && outcome !== "passedByCouncil";
}

/** How a year ended, in the place's own words. Null where only credits count. */
export function nameOutcome(
  outcome: NonNullable<PaperStudent["outcome"]>,
  words: PaperFacts["words"],
): string | null {
  return {
    credits: null,
    failed: words.stays,
    passed: words.passed,
    passedByCouncil: words.passedByCouncil,
    plan: words.plan,
    recovery: words.recovery,
  }[outcome];
}

type Line = NonNullable<Subject["terms"][string]>["lines"][number];

/** One line for each skill or habit, as it was called last, with its level in every term it was marked. */
function toSkillRows(sheet: Sheet, { terms }: Subject, isOne: (line: Line) => boolean) {
  const { facts, listed } = sheet;

  const found = listed.flatMap(({ key }) =>
    (terms[key]?.lines ?? []).filter((line) => isOne(line)),
  );

  return [...new Map(found.map(({ line, title }) => [line, title]))].map(([line, title]) => ({
    label: title,
    values: listed.map(({ key }) => {
      const term = terms[key];
      const own = term?.lines.find((one) => one.line === line);
      const value = own?.value ?? null;
      const gradeKey = term?.gradeKey ?? "";

      return own?.isHabit
        ? (findLetter({
            language: facts.language,
            scale: pickScale({ ...facts, gradeKey, kind: "habit" }),
            value,
          })?.letter ?? NOTHING)
        : sayMark({ facts, scale: facts.scales[gradeKey] ?? null, value }).whole;
    }),
  }));
}

/** Each subject's skills under its name, and then how the student works, from every subject together. */
function listSkills(sheet: Sheet, named: { label: string; subject: Subject }[]): SkillGroup[] {
  const subjects = named.map(({ label, subject }) => ({
    habits: toSkillRows(sheet, subject, ({ isHabit }) => isHabit),
    label,
    skills: toSkillRows(sheet, subject, ({ isHabit }) => !isHabit),
  }));

  const withHabits = subjects.filter(({ habits }) => habits.length > 0);

  // The same habit in two subjects says which one it's of.
  const habits = withHabits.flatMap(({ habits: rows, label }) =>
    withHabits.length > 1
      ? rows.map((row) => ({ ...row, label: `${row.label} · ${label}` }))
      : rows,
  );

  return [
    ...subjects.map(({ label, skills }) => ({ heading: label, rows: skills })),
    { heading: sheet.facts.words.habits, rows: habits },
  ].filter(({ rows }) => rows.length > 0);
}

/** The levels of the grades these habits were marked in, for whoever only sees a letter. */
function listSkillKey({ facts, listed }: Sheet, subjects: readonly Subject[]) {
  const grades = subjects.flatMap(({ terms }) =>
    listed.flatMap(({ key }) => {
      const term = terms[key];
      return term?.lines.some(({ isHabit }) => isHabit) ? [term.gradeKey] : [];
    }),
  );

  return toLetterKey(
    [...new Set(grades)].map((gradeKey) => facts.habitScales[gradeKey] ?? null),
    facts.language,
  );
}

/** What isn't a subject's: attendance, the mark to pass and how the year ended. */
function listFacts(sheet: Sheet): ReportCardContent["facts"] {
  const {
    facts: { language, words },
    shows,
    student: { absences, attendance, outcome, scale },
  } = sheet;

  const percent = new Intl.NumberFormat(language, { maximumFractionDigits: 1, style: "percent" });

  const isYearOver = isUpToTheEnd(sheet);

  // Straight As that end in "Stays in the grade" say nothing to a family without the days missed.
  const showsAttendance = shows.has("attendance") || (isYearOver && outcome === "failed");

  const shown = {
    [words.absences]:
      shows.has("absences") && !hasOwnAbsences(sheet) && absences !== null
        ? String(absences)
        : null,
    [words.attendance]: showsAttendance && attendance !== null ? percent.format(attendance) : null,
    [words.passMark]:
      shows.has("pass-mark") && isMarked(scale) ? sayValue(sheet, getPassMark(scale)).whole : null,
    [words.result]: isYearOver && outcome ? nameOutcome(outcome, words) : null,
  };

  return [words.attendance, words.absences, words.passMark, words.result].flatMap((label) => {
    const value = shown[label];
    return value ? [{ label, value }] : [];
  });
}

/** Each teacher's own words, where the place prints them or gives nothing else. */
function listComments(sheet: Sheet, named: { label: string; subject: Subject }[]) {
  const { shows, student, term } = sheet;

  if (!shows.has("comment") && student.scale?.kind !== "comment") {
    return [];
  }

  return named.flatMap(({ label, subject }) => {
    const text = term
      ? subject.terms[term.key]?.comment
      : findLatest(sheet, subject, ({ comment }) => comment);

    return text ? [{ from: label, text }] : [];
  });
}

/**
 * Turns the facts of one student into the paper their place prints: Brazil's marks by term with the pass
 * mark, the United States' number and letter, England's words with attendance. The template is a list of
 * what to show, so a new country adds a file and no code.
 */
export function toReportCard({ facts, student, termKey }: Asked): ReportCardContent {
  const { className, language, languages, subjects, template, terms, words, yearName } = facts;
  const upTo = termKey === null ? terms.length : terms.findIndex(({ key }) => key === termKey) + 1;
  const listed = terms.slice(0, upTo);

  const sheet: Sheet = {
    facts,
    listed,
    name: (localized) => readName({ language, languages, name: localized }),
    shows: new Set(template.shows),
    student,
    term: termKey === null ? null : (listed.at(-1) ?? null),
    termKey,
  };

  const { name, shows, term } = sheet;
  const columns = listColumns(sheet);

  const named = student.subjects.map((subject) => ({
    label: name(subjects.find(({ id }) => id === subject.id)?.name ?? {}),
    subject,
  }));

  // A subject with nothing to show yet, or in a grade with comments alone, has no line. One with a level for
  // each skill has those instead.
  const marked = isMarked(student.scale)
    ? named.filter(({ subject }) => {
        const own = Object.values(subject.terms);
        const isBySkill = own.some(({ lines }) => lines.some(({ isHabit }) => !isHabit));
        return own.length > 0 && !(isBySkill && own.every(({ value }) => value === null));
      })
    : [];

  const skills = listSkills(sheet, named);

  return {
    columns: [
      { label: words.subject },
      ...columns.map(({ isResult, label }) => ({ isResult, label })),
    ],
    comments: listComments(sheet, named),
    details: [
      [words.reportCard, term ? name(term.name) : yearName].join(" · "),
      [student.gradeName && name(student.gradeName), className].filter(Boolean).join(" · "),
    ],
    facts: listFacts(sheet),
    note: shows.has("meeting") ? words.talkAboutIt : null,
    rows: marked.map(({ label, subject }) => ({
      label,
      values: columns.map(({ read }) => read(subject)),
    })),
    signatures: [words.principal, words.guardian],
    skillColumns: skills.length > 0 ? listed.map((one) => name(one.name)) : [],
    skillKey: listSkillKey(sheet, student.subjects),
    skills,
    student: student.name,
  };
}
