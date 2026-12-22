import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { isSameNameWord, toNameWords } from "@zoonk/utils/name-words";
import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  getStatedSubjectQuestions,
  getSubjectQuestions,
} from "../../library/exams/subject-questions";
import { sumKnown } from "../_utils/sum-known";
import { findPartSections, findSubjectSections } from "../mocks/exam-parts";
import { listCountedSections } from "../mocks/mock-day-sections";
import { isObjectiveSection, isQuestionSubject, isWrittenOnly } from "../mocks/written-subject";
import { listCountedSubjects } from "./choice-groups";
import { listNamedParts, scopeToParts } from "./exam-part-scope";
import { keepNamedPicks } from "./named-picks";
import { scopeFormats } from "./scope-formats";

type Subject = ExamStructure["subjects"][number];
type Mock = NonNullable<ExamStructure["mock"]>;
type Section = Mock["sections"][number];

const NUMERAL = /^(?:[ivxlc]+|\d+)$/u;

const SCRIPTS = [
  /\p{Script=Latin}/u,
  /\p{Script=Han}/u,
  /\p{Script=Hiragana}/u,
  /\p{Script=Katakana}/u,
  /\p{Script=Hangul}/u,
  /\p{N}/u,
];

/** NFKC so a learner's 数学I and a notice's 数学Ⅰ are the same name. */
function toKey(name: string): string {
  return normalizeString(name.normalize("NFKC"));
}

function toNames(subject: Subject): string[] {
  return [subject.name, subject.shortName ?? ""].map((name) => toKey(name)).filter(Boolean);
}

function isSameScript(first: string, second: string): boolean {
  return SCRIPTS.some((script) => script.test(first) && script.test(second));
}

/**
 * Names written without spaces (数学Ⅰ，数学A) can only start with the learner's word, ending where
 * the script changes: 数学 starts 数学Ⅰ but 数学I doesn't start 数学Ⅱ, and 国語 inside 外国語 is
 * another subject.
 */
function startsName({ name, said }: { name: string; said: string }): boolean {
  const next = name.slice(said.length, said.length + 1);
  const last = said.slice(-1);
  return name.startsWith(said) && !(next && last && isSameScript(last, next));
}

/** "math" starts "mathematics", but a numbered subject (数学II) never starts another (数学III). */
function isSameWord({ said, word }: { said: string; word: string }): boolean {
  const [short, long] = said.length <= word.length ? [said, word] : [word, said];
  return isSameNameWord(said, word) && !NUMERAL.test(long.slice(short.length));
}

function namesWords({ name, said }: { name: string; said: string }): boolean {
  const words = toNameWords(name);
  const saidWords = toNameWords(said);

  return (
    saidWords.length > 0 &&
    saidWords.every((part) => words.some((word) => isSameWord({ said: part, word })))
  );
}

function namesPartly({ said, subject }: { said: string; subject: Subject }): boolean {
  return toNames(subject).some((name) => startsName({ name, said }) || namesWords({ name, said }));
}

function namesExactly({ said, subject }: { said: string; subject: Subject }): boolean {
  const groups = [...listSubjectGroups(subject), subject.choiceGroup].flatMap((name) =>
    name ? [toKey(name)] : [],
  );

  return [...toNames(subject), ...groups].includes(said);
}

function findNamedSubjects({
  said,
  subjects,
}: {
  said: string;
  subjects: readonly Subject[];
}): Subject[] {
  if (!said) {
    return [];
  }

  const exact = subjects.filter((subject) => namesExactly({ said, subject }));
  return exact.length > 0 ? exact : subjects.filter((subject) => namesPartly({ said, subject }));
}

function addParts({ named, subjects }: { named: Set<string>; subjects: readonly Subject[] }) {
  return new Set([
    ...named,
    ...subjects.flatMap((subject) =>
      subject.partOf && named.has(subject.partOf) ? [subject.name] : [],
    ),
  ]);
}

/** An option taken only with others brings them, so a pick of it stays one candidates can make. */
function addFixedPicks({
  named,
  structure,
}: {
  named: Set<string>;
  structure: ExamStructure;
}): Set<string> {
  const picks = (structure.choiceGroups ?? []).flatMap((group) => group.fixedPicks ?? []);
  const touched = picks.filter((pick) => pick.some((name) => named.has(name)));
  return new Set([...named, ...touched.flat()]);
}

/** A subject in several parts counts only its questions in the part the section sits. */
function countSectionQuestions({
  section,
  structure,
  subject,
}: {
  section?: string;
  structure: ExamStructure;
  subject: Subject;
}): number | null {
  const parts = listSubjectGroups(subject);

  const part =
    section && parts.length > 1
      ? parts.find((name) => findPartSections({ part: name, sections: [section] }).length > 0)
      : undefined;

  return part
    ? getStatedSubjectQuestions({ part, structure, subject })
    : getSubjectQuestions({ structure, subject });
}

function countQuestions({
  section,
  structure,
  subjects,
}: {
  section?: string;
  structure: ExamStructure;
  subjects: readonly Subject[];
}): number | null {
  return sumKnown(
    listCountedSubjects({
      all: structure.subjects,
      choiceGroups: structure.choiceGroups,
      subjects,
    }).map((subject) => countSectionQuestions({ section, structure, subject })),
    0,
  );
}

/** The kept subjects' questions out of all the asked ones'; all of it when either is unstated. */
function getKeptShare({
  asked,
  kept,
  section,
  structure,
}: {
  asked: readonly Subject[];
  kept: ReadonlySet<string>;
  section?: string;
  structure: ExamStructure;
}): number {
  const ours = asked.filter((subject) => kept.has(subject.name));
  const own = countQuestions({ section, structure, subjects: ours });
  const total = countQuestions({ section, structure, subjects: asked });

  return total && own !== null ? Math.min(1, own / total) : 1;
}

function scaleBy(value: number | null, share: number): number | null {
  return value === null ? null : Math.max(1, Math.round(value * share));
}

/**
 * The sections that ask a kept subject, a shared one cut to the kept subjects' share of its
 * questions and time; null when no section is found to ask one. A total stated only for the exam is
 * shared out first. Who sits a paper is read from the `whole` exam when `structure` leaves out a
 * choice's other options. While a choice waits (`waiting`), a section no subject is found in stays
 * whole, since nothing says the learner doesn't sit it.
 */
export function scopeSections({
  kept,
  structure,
  waiting = false,
  whole = structure,
}: {
  kept: ReadonlySet<string>;
  structure: ExamStructure;
  waiting?: boolean;
  whole?: Pick<ExamStructure, "subjects">;
}): Section[] | null {
  const sections = listCountedSections(structure);
  const names = sections.map((section) => section.name);
  const objective = sections.filter((section) => section.kind === "objective");

  // An exam's only objective section asks every subject answered as questions.
  const asking = (subject: Subject) => {
    const found = findSubjectSections({ sections: names, structure: whole, subject });
    const isOnly = found.length === 0 && objective.length === 1;

    return isOnly && !isWrittenOnly({ structure, subject })
      ? objective.map(({ name }) => name)
      : found;
  };

  if (!structure.subjects.some((subject) => kept.has(subject.name) && asking(subject).length > 0)) {
    return null;
  }

  return sections.flatMap((section) => {
    // An essay the sitting is named after ("Prova Objetiva e Prova Discursiva") asks no questions.
    const asks = (subject: Subject) =>
      asking(subject).includes(section.name) &&
      (!isObjectiveSection(section) || isQuestionSubject({ structure, subject }));

    const asked = structure.subjects.filter((subject) => asks(subject));

    if (waiting && !whole.subjects.some((subject) => asks(subject))) {
      return [section];
    }

    const share = asked.some((subject) => kept.has(subject.name))
      ? getKeptShare({ asked, kept, section: section.name, structure })
      : 0;

    if (share === 0) {
      return [];
    }

    return share === 1
      ? [section]
      : [
          {
            ...section,
            minutes: scaleBy(section.minutes, share),
            questions: scaleBy(section.questions, share),
          },
        ];
  });
}

/**
 * Part of an exam has no share of the exam's points to score on, so its mock counts right answers.
 * When no section matches, let the mock use only the selected subjects' questions.
 */
function scopeMock({
  kept,
  structure,
}: {
  kept: ReadonlySet<string>;
  structure: ExamStructure;
}): ExamStructure["mock"] {
  const { mock } = structure;

  if (!mock) {
    return mock;
  }

  const { finalShares: _shares, marking: _marking, parts: _parts, ...rest } = mock.scoring;
  const scoring = { ...rest, totalMinimum: null };
  const sections = scopeSections({ kept, structure });

  if (!sections && mock.sections.length > 0) {
    return null;
  }

  if (!sections) {
    const share = getKeptShare({ asked: structure.subjects, kept, structure });

    return {
      ...mock,
      scoring,
      timeLimitMinutes: scaleBy(mock.timeLimitMinutes, share),
      totalQuestions: scaleBy(mock.totalQuestions, share),
    };
  }

  return {
    ...mock,
    scoring,
    sections,
    timeLimitMinutes: sumKnown(
      sections.map((section) => section.minutes),
      0,
    ),
    totalQuestions: sumKnown(
      sections.map((section) => section.questions),
      0,
    ),
  };
}

export function resolveExamSubjects({
  examSubjects,
  structure,
}: {
  examSubjects: readonly string[];
  structure: ExamStructure;
}) {
  const matches = [...new Set(examSubjects)].map((said) => ({
    said,
    subjects: findNamedSubjects({ said: toKey(said), subjects: structure.subjects }),
  }));

  const missing = matches.flatMap(({ said, subjects }) => (subjects.length > 0 ? [] : [said]));
  const named = new Set(matches.flatMap(({ subjects }) => subjects.map((subject) => subject.name)));
  return { missing, named };
}

export function scopeExamStructure({
  examSubjects,
  structure,
}: {
  examSubjects: readonly string[];
  structure: ExamStructure;
}): ExamStructure {
  if (examSubjects.length === 0) {
    return structure;
  }

  const { missing, named } = resolveExamSubjects({ examSubjects, structure });

  if (named.size === 0) {
    return { ...structure, formats: [], mock: null, pastQuestions: null, subjects: [] };
  }

  const withPicks = addFixedPicks({ named, structure });
  const kept = addParts({ named: withPicks, subjects: structure.subjects });

  const parts = listNamedParts({
    examSubjects: examSubjects.filter((name) => !missing.includes(name)),
    structure,
  });

  const scoped = parts.length > 0 && scopeToParts({ kept, parts, structure });

  if (scoped) {
    return { ...scoped, formats: scopeFormats({ mock: scoped.mock, whole: structure }) };
  }

  const { pastQuestions } = structure;
  const mock = scopeMock({ kept, structure });

  return {
    ...structure,
    ...(structure.choiceGroups && { choiceGroups: keepNamedPicks({ kept, structure }) }),
    formats: scopeFormats({ mock, whole: structure }),
    mock,
    ...(pastQuestions && {
      pastQuestions: {
        ...pastQuestions,
        subjects: pastQuestions.subjects.filter(({ name }) => kept.has(name)),
      },
    }),
    subjects: structure.subjects.filter((subject) => kept.has(subject.name)),
  };
}
