import { isDeepStrictEqual } from "node:util";
import { type ExamEdition, type ExamStructure } from "../../library/exams/blueprint-contract";
import { type ExamEntry } from "../../library/exams/exam-entries";
import { getEntryPay } from "../../library/exams/exam-pay";
import { getGroupLabel } from "../../library/exams/group-label";
import { type ExamWithEntries } from "../../library/exams/load-exam-entries";
import { getPartSeats } from "../../library/exams/subject-questions";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { countStatedQuestions } from "../_utils/count-stated-questions";
import { getExamCalendarDay, getPlanExamDays } from "../_utils/plan-exam-days";
import { subjectLabels } from "../_utils/subject-labels";
import { listSubjectWorth } from "../_utils/subject-worth";
import { sumKnown } from "../_utils/sum-known";
import { listChoiceGroups } from "../choices/choice-groups";
import { toChosenStructure } from "../choices/exam-choices";
import { isWrittenSubject } from "../mocks/written-subject";
import { type ExamPage, type ExamPageJob, type ExamPageSubject } from "./exam-page-contract";

type Subject = ExamStructure["subjects"][number];

const MIN_HEADINGS = 2;
const YEAR_DIGITS = 4;

function listTopics({ topicGroups = [], topics }: Subject): string[] {
  return topicGroups.length >= MIN_HEADINGS ? topicGroups.map((group) => group.name) : topics;
}

/** `onlyFor` already says whose subject it is, so the name doesn't repeat it: "English (Auditor)". */
function nameSubject({
  label,
  subject: { name, onlyFor = [] },
}: {
  label: (name: string) => string;
  subject: Subject;
}): string {
  const option = onlyFor.find((only) => name.endsWith(` (${only})`));
  return option ? name.slice(0, -` (${option})`.length) : label(name);
}

function toPart({
  label,
  name,
  structure,
  subjects,
  taken,
}: {
  label: (name: string) => string;
  name: string | null;
  structure: ExamStructure;
  subjects: Subject[];
  /** The option the whole entry is for, which its subjects needn't say they're for. */
  taken: string | undefined;
}): ExamPage["parts"][number] {
  const toSubject = (subject: Subject): ExamPageSubject => ({
    name: nameSubject({ label, subject }),
    onlyFor: (subject.onlyFor ?? [])
      .filter((option) => option !== taken)
      .map((option) => label(option)),
    questions: countStatedQuestions({ structure, subject }),
    topics: listTopics(subject),
  });

  const choices = listChoiceGroups({ choiceGroups: structure.choiceGroups, subjects });
  const chosen = new Set(choices.map((choice) => choice.name));

  const everyones = subjects
    .filter((subject) => !(subject.choiceGroup && chosen.has(subject.choiceGroup)))
    .map((subject) => toSubject(subject));

  const questions = (name && getPartSeats({ name, structure })) || null;

  // A part that is one subject, such as the essay, would say its name twice.
  const isItsSubject =
    choices.length === 0 &&
    everyones.every((subject) => subject.name === name && (subject.questions || !questions));

  return {
    choices: choices.map(({ fewest, fixedPicks, name: choice, options, take }) => ({
      fewest,
      name: choice,
      options: options.map((option) => toSubject(option)),
      take: fixedPicks.length > 0 ? null : take,
    })),
    name: isItsSubject ? null : name,
    questions: isItsSubject ? null : questions,
    subjects: everyones,
  };
}

function toPublicUrl(url: string | null): string | null {
  const parsed = url && URL.canParse(url) ? new URL(url) : null;
  return parsed?.protocol === "https:" || parsed?.protocol === "http:" ? parsed.href : null;
}

/**
 * A subject inside another one is part of its topics, so it isn't listed beside it, unless it's one
 * candidates pick: ENEM's languages paper holds a choice of English or Spanish.
 */
function listOwnSubjects(structure: ExamStructure): Subject[] {
  const names = new Set(structure.subjects.map((subject) => subject.name));

  const picked = new Set(
    listChoiceGroups(structure).flatMap((group) => group.options.map((option) => option.name)),
  );

  return structure.subjects.filter(
    ({ name, partOf }) => !partOf || !names.has(partOf) || picked.has(name),
  );
}

/** The next day a document names, confirmed or probable; never one worked out from an older edition. */
function findNamedDay({
  edition,
  structure,
  today,
}: {
  edition: ExamEdition;
  structure: ExamStructure;
  today: string;
}): Pick<ExamPage, "examDate" | "examDateExpected"> {
  const { days, estimated } = getPlanExamDays({
    blueprint: { edition, structure },
    details: {},
    goalDate: null,
    today,
  });

  const date = days[0]?.date ?? null;
  const probable = edition.expectedFrom?.dates.some((day) => day.date === date) ?? false;

  return estimated && !probable
    ? { examDate: null, examDateExpected: false }
    : { examDate: date, examDateExpected: estimated };
}

function toYear(isoDate: string): number {
  return Number(isoDate.slice(0, YEAR_DIGITS));
}

/** The year of its last exam day gone by, or of an edition from an earlier year that names none. */
function findLastYear({
  edition: { dates, year },
  today,
}: {
  edition: ExamEdition;
  today: string;
}): number | null {
  const held = dates
    .filter(({ date, kind }) => kind === "exam" && date <= today)
    .map(({ date }) => toYear(date));

  if (held.length > 0) {
    return Math.max(...held);
  }

  return year !== null && year < toYear(today) ? year : null;
}

/** What one of the exam's jobs, phases or papers asks, which can be an option of a notice read for all. */
function readEntry({
  entry: { id, name: entryName, pick, reading },
  now,
}: {
  entry: ExamEntry;
  now: Date;
}): ExamPageJob {
  const { edition, structure: whole } = readLearnerExamContent(reading);

  const structure = pick
    ? toChosenStructure({ picks: { examChoices: [pick], examSubjects: [] }, structure: whole })
    : whole;

  const own = listOwnSubjects(structure);
  const label = subjectLabels({ areas: [], subjects: structure.subjects });
  const parts = Map.groupBy(own, (subject) => getGroupLabel({ structure, subject }));

  const order = [...(structure.mock?.scoring.parts ?? []), ...(structure.mock?.sections ?? [])].map(
    (part) => part.name,
  );

  const rank = (name: string | null) =>
    name && order.includes(name) ? order.indexOf(name) : order.length;

  const inOrder = [...parts].toSorted(([first], [second]) => rank(first) - rank(second));

  const pageParts = inOrder.map(([name, subjects]) =>
    toPart({ label, name, structure, subjects, taken: pick?.subjects[0] }),
  );

  const { today } = getExamCalendarDay({ edition, now });
  const day = findNamedDay({ edition, structure, today });

  return {
    board: reading.board,
    ...day,
    id,
    lastYear: day.examDate ? null : findLastYear({ edition, today }),
    name: entryName,
    noticeUrl: toPublicUrl(edition.noticeUrl),
    parts: pageParts,
    pay: getEntryPay({ pick, reading }),
    questions: countEntryQuestions({ edition, parts: pageParts, structure }),
    worth: listSubjectWorth(structure),
  };
}

/** The notice's own total, or what its parts add up to. Written answers aren't counted as questions. */
function countEntryQuestions({
  edition,
  parts,
  structure,
}: {
  edition: ExamEdition;
  parts: ExamPage["parts"];
  structure: ExamStructure;
}): number | null {
  const written = new Set(
    structure.subjects
      .filter((subject) => isWrittenSubject({ structure, subject }))
      .map(({ name }) => name),
  );

  const counts = parts.flatMap(({ choices, questions, subjects }) => {
    const asked = subjects.filter(({ name }) => !written.has(name)).map((item) => item.questions);
    return questions ? [questions] : [...asked, ...choices.map(() => null)];
  });

  return (
    edition.questionCount ||
    (counts.every((count) => count !== null) ? sumKnown(counts) || null : null)
  );
}

function getShared<T>(values: readonly T[]): T | null {
  const [first, ...others] = new Set(values);
  return others.length === 0 ? (first ?? null) : null;
}

function joinNames(names: readonly (string | null)[]): string | null {
  return names.filter(Boolean).join(" · ") || null;
}

function getSharedObject<T>(values: readonly T[]): T | null {
  const [first = null, ...others] = values;
  return others.every((value) => isDeepStrictEqual(value, first)) ? first : null;
}

/** An exam that is one: its only part says the notice's whole count when it has none of its own. */
function toWholePage({ job, jobs }: { job: ExamPageJob; jobs: ExamPageJob[] }): ExamPage {
  const { id: _id, name: _name, questions, ...page } = job;
  const [part, ...others] = page.parts;

  return {
    ...page,
    jobs,
    parts:
      part && others.length === 0
        ? [{ ...part, questions: part.questions ?? questions }]
        : page.parts,
  };
}

/** What the exam's jobs, phases or papers share, and each one's own, for an exam that has them. */
export function toExamPage({
  exam: { entries, name },
  now,
}: {
  exam: Pick<ExamWithEntries, "entries" | "name">;
  now: Date;
}): ExamPage {
  const jobs = entries.map((entry) => readEntry({ entry, now }));
  const [only, ...others] = jobs;

  if (only && others.length === 0) {
    return toWholePage({ job: only, jobs: only.name === name ? [] : jobs });
  }

  const examDate = getShared(jobs.map((job) => job.examDate));

  return {
    board: getShared(jobs.map((job) => job.board)),
    examDate,
    // One notice still calls the day they share probable, so it can move.
    examDateExpected: examDate !== null && jobs.some((job) => job.examDateExpected),
    jobs,
    lastYear: getShared(jobs.map((job) => job.lastYear)),
    noticeUrl: getShared(jobs.map((job) => job.noticeUrl)),
    parts: jobs.flatMap((job) =>
      job.parts.map((part) => ({ ...part, name: joinNames([job.name, part.name]) })),
    ),
    pay: getSharedObject(jobs.map(({ pay }) => pay)),
    worth: getSharedObject(jobs.map(({ worth }) => worth)) ?? [],
  };
}
