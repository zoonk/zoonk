import { type ExamEdition, type ExamStructure } from "../../library/exams/blueprint-contract";
import { getGroupLabel } from "../../library/exams/group-label";
import { listSubjectParts } from "../../library/exams/subject-membership";
import { getPartSeats, getStatedSubjectQuestions } from "../../library/exams/subject-questions";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { getExamCalendarDay, getPlanExamDays } from "../_utils/plan-exam-days";
import { subjectLabels } from "../_utils/subject-labels";
import { sumKnown } from "../_utils/sum-known";
import { listChoiceGroups } from "../choices/choice-groups";
import { type ExamPage, type ExamPageSubject } from "./exam-page-contract";

type Subject = ExamStructure["subjects"][number];

const MIN_HEADINGS = 2;

function listTopics({ topicGroups = [], topics }: Subject): string[] {
  return topicGroups.length >= MIN_HEADINGS ? topicGroups.map((group) => group.name) : topics;
}

/** The notice's own numbers only: a count taken from past papers would read as the official one. */
function countQuestions({ structure, subject }: { structure: ExamStructure; subject: Subject }) {
  const total = sumKnown(
    listSubjectParts(subject).map((part) =>
      getStatedSubjectQuestions({ part, structure, subject }),
    ),
  );

  return total || null;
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
}: {
  label: (name: string) => string;
  name: string | null;
  structure: ExamStructure;
  subjects: Subject[];
}): ExamPage["parts"][number] {
  const toSubject = (subject: Subject): ExamPageSubject => ({
    name: nameSubject({ label, subject }),
    onlyFor: (subject.onlyFor ?? []).map((option) => label(option)),
    questions: countQuestions({ structure, subject }),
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
  now,
  structure,
}: {
  edition: ExamEdition;
  now: Date;
  structure: ExamStructure;
}): Pick<ExamPage, "examDate" | "examDateExpected"> {
  const { today } = getExamCalendarDay({ edition, now });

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

function readReading({ blueprint, now }: { blueprint: LearnerExamBlueprint; now: Date }): ExamPage {
  const { edition, structure } = readLearnerExamContent(blueprint);
  const own = listOwnSubjects(structure);
  const label = subjectLabels({ areas: [], subjects: structure.subjects });
  const parts = Map.groupBy(own, (subject) => getGroupLabel({ structure, subject }));

  const order = [...(structure.mock?.scoring.parts ?? []), ...(structure.mock?.sections ?? [])].map(
    (part) => part.name,
  );

  const rank = (name: string | null) =>
    name && order.includes(name) ? order.indexOf(name) : order.length;

  const inOrder = [...parts].toSorted(([first], [second]) => rank(first) - rank(second));

  const listed = inOrder.map(([name, subjects]) => toPart({ label, name, structure, subjects }));

  const [only] = listed;

  return {
    board: blueprint.board,
    ...findNamedDay({ edition, now, structure }),
    noticeUrl: toPublicUrl(edition.noticeUrl),
    parts:
      only && listed.length === 1
        ? [{ ...only, questions: only.questions ?? (edition.questionCount || null) }]
        : listed,
  };
}

function getShared<T>(values: readonly T[]): T | null {
  const [first, ...others] = new Set(values);
  return others.length === 0 ? (first ?? null) : null;
}

function joinNames(names: readonly (string | null)[]): string | null {
  return names.filter(Boolean).join(" · ") || null;
}

/** An exam read for several jobs, phases or papers: what they share, and each one's own parts under its name. */
export function toExamPage({
  now,
  readings,
}: {
  now: Date;
  readings: readonly LearnerExamBlueprint[];
}): ExamPage {
  const pages = readings.map((blueprint) => ({
    page: readReading({ blueprint, now }),
    role: blueprint.role,
  }));

  const [only] = pages;

  if (only && pages.length === 1) {
    return only.page;
  }

  const examDate = getShared(pages.map(({ page }) => page.examDate));

  return {
    board: getShared(pages.map(({ page }) => page.board)),
    examDate,
    // One notice still calls the day they share probable, so it can move.
    examDateExpected: examDate !== null && pages.some(({ page }) => page.examDateExpected),
    noticeUrl: getShared(pages.map(({ page }) => page.noticeUrl)),
    parts: pages.flatMap(({ page, role }) =>
      page.parts.map((part) => ({ ...part, name: joinNames([role, part.name]) })),
    ),
  };
}
