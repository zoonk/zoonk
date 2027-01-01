import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintContent, type ExamEdition, type ExamStructure } from "./blueprint-contract";
import { mergeChoiceCounts } from "./choice-counts";
import { isNewerBasis } from "./exam-days-check";
import { isObjectiveTestUnread } from "./objective-test";
import { countsEverySubject } from "./subject-questions";
import { toTopicKey } from "./topic-key";
import { withWrittenTaskKeys } from "./written-tasks";

export type BlueprintChange = { after: unknown; before: unknown; field: string };

export type BlueprintMerge = { changes: BlueprintChange[]; content: BlueprintContent };

type Section = { after: unknown; before: unknown; field: string; isEmpty: boolean };

const RESTATING_KEYS = new Set(["citation", "citations"]);

function withoutRestatements(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => withoutRestatements(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !RESTATING_KEYS.has(key))
        .toSorted(([first], [second]) => first.localeCompare(second))
        .map(([key, item]) => [key, withoutRestatements(item)]),
    );
  }

  return value;
}

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(withoutRestatements(first)) === JSON.stringify(withoutRestatements(second));
}

function isEmptyValue(value: unknown): boolean {
  return value === null || (Array.isArray(value) && value.length === 0);
}

function getSections({
  current,
  next,
}: {
  current: BlueprintContent;
  next: BlueprintContent;
}): Section[] {
  const pairs: [string, unknown, unknown][] = [
    ["subjects", current.structure.subjects, next.structure.subjects],
    ["formats", current.structure.formats, next.structure.formats],
    ["rules", current.structure.rules, next.structure.rules],
    ["mock", current.structure.mock, next.structure.mock],
    ["edition.year", current.edition.year, next.edition.year],
    ["edition.questionCount", current.edition.questionCount, next.edition.questionCount],
    ["edition.noticeUrl", current.edition.noticeUrl, next.edition.noticeUrl],
    ["edition.dates", current.edition.dates, next.edition.dates],
    ["topicFrequency", current.topicFrequency, next.topicFrequency],
  ];

  const losesSubjects = isObjectiveTestUnread(next) && !isObjectiveTestUnread(current);

  return pairs.map(([field, before, after]) => ({
    after,
    before,
    field,
    isEmpty:
      (field === "subjects" && losesSubjects) ||
      (isEmptyValue(after) &&
        !(field === "edition.dates" && next.edition.expectedFrom?.dates.length)),
  }));
}

function isChanged(section: Section): boolean {
  return !section.isEmpty && !isSame(section.before, section.after);
}

export function keepOmittedDays({ current, next }: { current: ExamEdition; next: ExamEdition }) {
  const confirmed = new Set(next.dates.filter((day) => day.kind === "exam").map((day) => day.date));

  const omitted = current.dates.filter(
    (day) =>
      day.kind === "exam" &&
      !confirmed.has(day.date) &&
      !next.expectedFrom?.dates.some(
        (estimate) =>
          estimate.date === day.date && estimate.citation.sourceId === day.citation.sourceId,
      ),
  );

  return [...next.dates, ...omitted].toSorted((first, second) =>
    first.date.localeCompare(second.date),
  );
}

type EditionMergeInput = {
  changedFields: ReadonlySet<string>;
  current: ExamEdition;
  next: ExamEdition;
};

/** A reading of the same edition that states no exam days keeps the ones looked up for it. */
function mergeDates({ changedFields, current, next }: EditionMergeInput): ExamEdition["dates"] {
  if (!changedFields.has("edition.dates")) {
    return current.dates;
  }

  const keepsExamDays =
    !changedFields.has("edition.year") && !next.dates.some((date) => date.kind === "exam");

  return keepsExamDays ? keepOmittedDays({ current, next }) : next.dates;
}

function mergeBasis({ current, next }: { current: ExamEdition; next: ExamEdition }) {
  const basis = current.expectedFrom;
  const incoming = next.expectedFrom;

  if (!basis || !incoming?.dates.length) {
    return basis ?? incoming;
  }

  if (!isNewerBasis({ next: incoming.dates, stored: basis.dates })) {
    return basis;
  }

  return {
    ...basis,
    dates: incoming.dates,
    earlier: [...(basis.earlier ?? []), ...basis.dates],
    oneDatePerCandidate: incoming.oneDatePerCandidate ?? next.oneDatePerCandidate,
  };
}

/** A later notice's days replace the ones plans may have estimated theirs from, so those stay known. */
function keepNoticeDays({
  basis,
  current,
  dates,
}: {
  basis: ExamEdition["expectedFrom"];
  current: ExamEdition;
  dates: ExamEdition["dates"];
}): ExamEdition["expectedFrom"] {
  const examDays = dates.filter((day) => day.kind === "exam");

  const replaced = current.dates.filter(
    (day) => day.kind === "exam" && examDays.every((next) => day.date < next.date),
  );

  return examDays.length > 0 && replaced.length > 0
    ? { ...basis, dates: basis?.dates ?? [], notices: [...(basis?.notices ?? []), ...replaced] }
    : basis;
}

export function mergeSchedule(input: EditionMergeInput) {
  const { current, next } = input;
  const dates = mergeDates(input);
  const basis = mergeBasis(input);

  const usesReading = dates.some((day) => day.kind === "exam")
    ? next.dates.some((day) => day.kind === "exam")
    : basis?.dates.length && basis.dates === next.expectedFrom?.dates;

  return {
    dates,
    expectedFrom: keepNoticeDays({ basis, current, dates }),
    oneDatePerCandidate: usesReading ? next.oneDatePerCandidate : current.oneDatePerCandidate,
  };
}

function mergeEdition(input: EditionMergeInput): ExamEdition {
  const { changedFields, current, next } = input;

  const hasNewCount =
    changedFields.has("edition.year") || changedFields.has("edition.questionCount");

  return {
    annexHashes: next.annexHashes,
    check: next.check,
    citations: hasNewCount ? next.citations : current.citations,
    jobs: next.jobs ?? current.jobs,
    ...mergeSchedule(input),
    noticeUrl: changedFields.has("edition.noticeUrl") ? next.noticeUrl : current.noticeUrl,
    questionCount: changedFields.has("edition.questionCount")
      ? next.questionCount
      : current.questionCount,
    sourceHash: next.sourceHash ?? current.sourceHash,
    sourceIds: next.sourceIds ?? current.sourceIds,
    timeZone: changedFields.has("edition.dates")
      ? (next.timeZone ?? current.timeZone)
      : (current.timeZone ?? next.timeZone),
    year: changedFields.has("edition.year") ? next.year : current.year,
  };
}

function keepPastQuestions({
  current,
  next,
  subjectsChanged,
}: {
  current: ExamStructure;
  next: ExamStructure;
  subjectsChanged: boolean;
}): ExamStructure["pastQuestions"] {
  const past = current.pastQuestions;

  return past && subjectsChanged && !countsEverySubject({ past, subjects: next.subjects })
    ? undefined
    : past;
}

type Subject = ExamStructure["subjects"][number];

function toSyllabusKey(subject: Subject): string {
  return [...new Set(subject.topics.map((topic) => toTopicKey(topic)))].toSorted().join("\n");
}

/** Past papers ranked and counted a subject's topics as they stood, so new topics need them again. */
function listChangedSyllabi({
  current,
  merged,
}: {
  current: readonly Subject[];
  merged: readonly Subject[];
}): Set<string> {
  const after = new Map(
    merged.map((subject) => [normalizeString(subject.name), toSyllabusKey(subject)]),
  );

  return new Set(
    current
      .filter((subject) => after.get(normalizeString(subject.name)) !== toSyllabusKey(subject))
      .map((subject) => normalizeString(subject.name)),
  );
}

function withLookups({
  current,
  merged,
  next,
  subjectsChanged,
}: {
  current: ExamStructure;
  merged: readonly Subject[];
  next: ExamStructure;
  subjectsChanged: boolean;
}) {
  const changed = listChangedSyllabi({ current: current.subjects, merged });
  const hasNewSyllabus = (name: string) => changed.has(normalizeString(name));

  const stored = keepPastQuestions({ current, next, subjectsChanged });

  const counted = stored?.subjects.some((subject) => hasNewSyllabus(subject.name))
    ? undefined
    : stored;

  const frequency = current.pastTopicFrequency;
  const ranked = frequency?.subjects.filter((subject) => !hasNewSyllabus(subject.name)) ?? [];

  const kept =
    frequency && ranked.length < frequency.subjects.length
      ? { checkedAt: null, subjects: ranked }
      : frequency;

  const pastOptions = current.pastOptions ?? next.pastOptions;
  const pastQuestions = counted ?? next.pastQuestions;
  const pastTopicFrequency = kept ?? next.pastTopicFrequency;

  return {
    ...(pastOptions ? { pastOptions } : {}),
    ...(pastQuestions ? { pastQuestions } : {}),
    ...(pastTopicFrequency ? { pastTopicFrequency } : {}),
  };
}

function listExamDays(edition: ExamEdition): string {
  return edition.dates
    .flatMap((date) => (date.kind === "exam" ? [date.date] : []))
    .toSorted()
    .join(",");
}

export function movesExamDays({
  current,
  merged,
}: {
  current: BlueprintContent;
  merged: BlueprintContent;
}): boolean {
  return listExamDays(current.edition) !== listExamDays(merged.edition);
}

/**
 * The latest reading of the notice decides its subjects and formats, once `readOverStored` gave it
 * back what it only missed; a section it leaves empty keeps the stored one, as do the subjects when
 * it doesn't say what the objective test asks, and the lookups beside it stay only for what it
 * didn't change.
 */
export function mergeBlueprintContent({
  current,
  next: read,
}: {
  current: BlueprintContent;
  next: BlueprintContent;
}): BlueprintMerge {
  // A mock kept as stored keeps its task keys, which learners' written answers point to.
  const next = isSame(read.structure.mock, current.structure.mock)
    ? read
    : {
        ...read,
        structure: withWrittenTaskKeys({ current: current.structure, next: read.structure }),
      };

  const sections = getSections({ current, next })
    .filter((section) => isChanged(section))
    .map(({ after, before, field }) => ({
      after: withoutRestatements(after),
      before: withoutRestatements(before),
      field,
    }));

  const subjects = sections.some((section) => section.field === "subjects")
    ? next.structure.subjects
    : current.structure.subjects;

  const counts = mergeChoiceCounts({
    current: current.structure,
    merged: subjects,
    next: next.structure,
  });

  const changes = [...sections, ...counts.changes];
  const { choiceGroups } = counts;

  const changedFields = new Set(changes.map((change) => change.field));
  const has = (field: string) => changedFields.has(field);

  return {
    changes,
    content: {
      edition: mergeEdition({ changedFields, current: current.edition, next: next.edition }),
      structure: {
        ...(choiceGroups.length > 0 && { choiceGroups }),
        formats: has("formats") ? next.structure.formats : current.structure.formats,
        mock: has("mock") ? next.structure.mock : current.structure.mock,
        ...withLookups({
          current: current.structure,
          merged: subjects,
          next: next.structure,
          subjectsChanged: has("subjects"),
        }),
        rules: has("rules") ? next.structure.rules : current.structure.rules,
        subjects,
        testedLanguage: next.structure.testedLanguage ?? current.structure.testedLanguage ?? null,
      },
      topicFrequency: has("topicFrequency") ? next.topicFrequency : current.topicFrequency,
    },
  };
}
