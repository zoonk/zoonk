import { isDeepStrictEqual } from "node:util";
import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { type NumericEntry, type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type DomainShareSubject } from "@zoonk/ai/tasks/research/find-domain-shares";
import { type PartialCreditRule } from "@zoonk/ai/tasks/research/partial-credit";
import { isUsableBlueprint } from "@zoonk/core/library/exams/blueprint-content";
import { listShareSubjects } from "@zoonk/core/library/exams/domain-shares";
import { getFormatShares } from "@zoonk/core/library/exams/format-shares";
import { getMarkingPenalty } from "@zoonk/core/library/exams/marking-penalty";
import { toMaterialTopicName } from "@zoonk/core/library/exams/material-topics";
import { isContradiction, listOpenProblems } from "@zoonk/core/library/exams/reading-check";
import { findTaskSubjects } from "@zoonk/core/library/exams/written-task-subjects";
import { listSubjectGroups } from "@zoonk/utils/exam-groups";
import { normalizeString } from "@zoonk/utils/string";
import {
  type ExtractionEvalInput,
  type ExtractionEvalOutput,
  generateExtraction,
} from "./generate";
import { TEST_CASES } from "./test-cases";
import { type WrittenGrading, type WrittenTaskFact, hasGrading } from "./written-grading-checks";

type ExpectedFact =
  | { kind: "date"; date: string; dateKind?: ExtractionEvalOutput["dates"][number]["kind"] }
  /** `mock` checks the mock's own total, which sizes objective sittings without a count. */
  | { kind: "questionCount"; value: number; in?: "mock" }
  /**
   * `onlyFor`: the options whose candidates alone sit it, each matched by part of its name; empty
   * when every candidate does. Without it, who sits the subject isn't checked. `compulsory`: every
   * candidate sits it, so it's no option of a choice. `exact`: that name, not one containing it.
   */
  | {
      kind: "subject";
      name: string;
      compulsory?: true;
      exact?: true;
      onlyFor?: string[];
      questions?: number;
    }
  | { kind: "noSubject"; name: string }
  /** Without `subject`, any subject may hold the topic; `onlyFor` tells apart subjects of one name. */
  | { kind: "topic"; onlyFor?: string[]; subject?: string; topic: string }
  /** Learner material: every topic names an idea, never a copied line of notes or the subject's own title. */
  | { kind: "shortTopics" }
  | { kind: "group"; subject: string; group: string }
  | { kind: "subjectGroups"; subject: string; groups: string[] }
  | { kind: "groupedSubjects"; groups: string[] }
  /**
   * The part's official domains sit where the domain-share read asks about them, as the part's
   * headings or as the subjects it seats, whichever level the reading picked.
   */
  | { kind: "domains"; domains: string[]; part: string }
  /** `fixedPicks`: picks candidates take only whole, each option matched by part of its name. */
  | {
      kind: "choice";
      /** The least a candidate takes when candidates choose how many, up to `take`. */
      fewest?: number;
      fixedPicks?: string[][];
      options: string[];
      partOf?: string;
      take?: number;
    }
  /** Every candidate sits every subject: no subject is an option of a choice. */
  | { kind: "noChoice" }
  | { kind: "section"; day?: number; minutes?: number; name?: string; questions?: number }
  | { kind: "listeningParts"; parts: number; plays?: number; questions: number }
  | {
      kind: "format";
      format: ExtractionEvalOutput["formats"][number]["kind"];
      entry?: NumericEntry["kind"];
      partialCredit?: PartialCreditRule;
      select?: OptionSelect;
      share?: number;
    }
  | { kind: "noFormat"; format: ExtractionEvalOutput["formats"][number]["kind"] }
  /** A later module's or section's questions depend on how the candidate did on an earlier one. */
  | { kind: "adaptive"; value: boolean }
  | { kind: "scoring"; method: NonNullable<ExtractionEvalOutput["mock"]>["scoring"]["method"] }
  /** An empty `part` takes a row of any part, the whole exam's included. */
  | { kind: "markingRow"; part: string[]; points: number; wrongPoints?: number }
  | {
      kind: "scoredPart";
      maxPoints?: number;
      minimum?: PointsMinimum;
      part: string[];
      qualifying?: boolean;
      questions?: number;
    }
  | { kind: "totalMinimum"; minimum: PointsMinimum | null }
  | { kind: "finalShare"; parts: string[]; share: number }
  | { kind: "wrongPenalty"; value: number }
  | { kind: "scale"; max: number; min: number; scores?: number[] | null }
  | { kind: "breakAfter"; minutes: number }
  | { kind: "tools"; mentions: string }
  | { kind: "testedLanguage"; language: string | null }
  | { kind: "oneDatePerCandidate"; value: boolean }
  | { kind: "timeLimit"; minutes: number }
  | { kind: "session"; mentions: string }
  | { kind: "sharedClock" }
  /** Every written section's tasks added up, each with `handwritten` when given. */
  | { kind: "writtenTasks"; count: number; handwritten?: boolean }
  /** The written test named so keeps at least this many of its tasks. */
  | { kind: "writtenTest"; name: string; tasks: number }
  | WrittenTaskFact;

type WrittenTask = {
  count: number;
  grading?: WrittenGrading | null;
  handwritten?: boolean | null;
  lines?: number | null;
  points?: number | null;
  subjects?: string[] | null;
};

type PointsMinimum = { unit: "percent" | "points"; value: number };

export type ExtractionExpected = {
  facts: ExpectedFact[];
  usable?: boolean;
  /** Counts in the source for separate tests, outside this sitting. */
  separateTests?: string;
};

type Reading = {
  choiceGroups?: { fewest?: number | null; fixedPicks?: string[][]; name: string; take: number }[];
  dates: Pick<ExtractionEvalOutput["dates"][number], "date" | "kind">[];
  formats: (Pick<ExtractionEvalOutput["formats"][number], "kind"> & {
    entry?: NumericEntry | null;
    partialCredit?: PartialCreditRule | null;
    select?: OptionSelect | null;
    share?: number | null;
  })[];
  mock:
    | (Pick<
        NonNullable<ExtractionEvalOutput["mock"]>,
        "adaptive" | "timeLimitMinutes" | "totalQuestions"
      > & {
        scoring: Pick<NonNullable<ExtractionEvalOutput["mock"]>["scoring"], "method"> & {
          finalShares?: { parts: string[]; share: number }[];
          marking?: {
            part: string | null;
            points: number;
            questions: number | null;
            wrongPoints: number | null;
          }[];
          parts?: {
            maxPoints: number | null;
            minimum: PointsMinimum | null;
            name: string;
            qualifying: boolean;
            questions: number | null;
          }[];
          scale?: { max: number; min: number; table?: { scores: number[] } | null } | null;
          totalMinimum?: PointsMinimum | null;
          wrongPenalty?: number | null;
        };
        sections: (Pick<
          NonNullable<ExtractionEvalOutput["mock"]>["sections"][number],
          "day" | "minutes" | "name" | "questions"
        > & {
          breakAfterMinutes?: number | null;
          kind?: string;
          /** The reading's equal modules, which the stored blueprint lists as sections. */
          modules?: number | null;
          session?: string | null;
          tasks?: (WrittenTask & { plays?: number | null })[];
          tools?: string | null;
        })[];
      })
    | null;
  oneDatePerCandidate: boolean;
  questionCount: number | null;
  shareSubjects: DomainShareSubject[];
  subjects: (Pick<ExtractionEvalOutput["subjects"][number], "name" | "questions" | "topics"> & {
    choiceGroup?: string | null;
    group?: string | null;
    onlyFor?: string[];
    partOf?: string | null;
  })[];
  testedLanguage: string | null;
};

const MIN_SCORE = 6;
const SCORE_RANGE = 4;
const FACT_WEIGHT = 0.8;
const PASSAGE_WEIGHT = 0.2;

function hasSection({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "section" }>;
  reading: Reading;
}) {
  const sections = [
    ...(reading.mock?.sections ?? []).flatMap((section) => {
      const { minutes, modules, questions } = section;

      return modules && modules > 1
        ? [
            section,
            {
              ...section,
              minutes: minutes === null ? null : minutes / modules,
              questions: questions === null ? null : questions / modules,
            },
          ]
        : [section];
    }),
    ...reading.subjects.map((subject) => ({
      day: null,
      minutes: null,
      name: subject.name,
      questions: subject.questions,
    })),
  ];

  return sections.some(
    (section) =>
      (fact.questions === undefined || section.questions === fact.questions) &&
      (fact.minutes === undefined || section.minutes === fact.minutes) &&
      (fact.day === undefined || section.day === fact.day) &&
      (fact.name === undefined ||
        normalizeString(section.name).includes(normalizeString(fact.name))),
  );
}

function hasListeningParts({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "listeningParts" }>;
  reading: Reading;
}) {
  return (reading.mock?.sections ?? []).some((section) => {
    const tasks = section.tasks ?? [];

    return (
      section.kind === "listening" &&
      tasks.length === fact.parts &&
      tasks.every(
        (task) =>
          task.count === fact.questions && (fact.plays === undefined || task.plays === fact.plays),
      )
    );
  });
}

function sumQuestions(items: { questions: number | null }[]): number | null {
  const counts = items.map((item) => item.questions).filter((count) => count !== null);
  return counts.length > 0 ? counts.reduce((total, count) => total + count, 0) : null;
}

function getQuestionTotals(reading: Reading): number[] {
  return [
    reading.questionCount,
    reading.mock?.totalQuestions ?? null,
    sumQuestions(reading.mock?.sections ?? []),
    sumQuestions(reading.subjects),
  ].filter((total) => total !== null);
}

function hasSubjectGroups({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "subjectGroups" }>;
  reading: Reading;
}): boolean {
  const subject = findSubject({ name: fact.subject, reading });
  const groups = subject ? listSubjectGroups(subject).map((group) => normalizeString(group)) : [];

  return (
    groups.length === fact.groups.length &&
    fact.groups.every((wanted) => groups.some((group) => group.includes(normalizeString(wanted))))
  );
}

type ReadSubject = Reading["subjects"][number];

function isSatBy({ onlyFor, subject }: { onlyFor?: string[]; subject: ReadSubject }): boolean {
  const read = subject.onlyFor ?? [];

  return (
    onlyFor === undefined ||
    (read.length === onlyFor.length &&
      onlyFor.every((option) =>
        read.some((name) => normalizeString(name).includes(normalizeString(option))),
      ))
  );
}

function findTopicSubjects({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "topic" }>;
  reading: Reading;
}): ReadSubject[] {
  const { onlyFor, subject } = fact;

  if (!subject) {
    return reading.subjects;
  }

  if (onlyFor === undefined) {
    const found = findSubject({ name: subject, reading });
    return found ? [found] : [];
  }

  return reading.subjects.filter(
    (item) =>
      normalizeString(item.name).includes(normalizeString(subject)) &&
      isSatBy({ onlyFor, subject: item }),
  );
}

function findSubject({ name, reading }: { name: string; reading: Reading }) {
  const wanted = normalizeString(name);
  const exact = reading.subjects.find((subject) => normalizeString(subject.name) === wanted);

  const named = reading.subjects.filter((subject) =>
    normalizeString(subject.name).includes(wanted),
  );

  return exact ?? (named.length === 1 ? named[0] : undefined);
}

function hasGroupedSubjects({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "groupedSubjects" }>;
  reading: Reading;
}): boolean {
  const groups = reading.subjects.map((subject) => subject.group ?? null);

  return (
    groups.every((group) => group !== null) &&
    fact.groups.every((name) => groups.some((group) => namesPart({ name: group, names: [name] })))
  );
}

function hasDomains({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "domains" }>;
  reading: Reading;
}): boolean {
  const part = normalizeString(fact.part);

  return reading.shareSubjects.some(
    ({ headings, name }) =>
      normalizeString(name).includes(part) &&
      fact.domains.every((domain) =>
        headings.some((heading) => normalizeString(heading) === normalizeString(domain)),
      ),
  );
}

function hasChoice({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "choice" }>;
  reading: Reading;
}): boolean {
  const options = fact.options.map((option) =>
    reading.subjects.find(
      (subject) =>
        subject.choiceGroup && normalizeString(subject.name).includes(normalizeString(option)),
    ),
  );

  const groups = new Set(options.map((option) => option?.choiceGroup ?? null));
  const [group] = groups;

  const isInside = (option: Reading["subjects"][number] | undefined) =>
    fact.partOf === undefined ||
    normalizeString(option?.partOf ?? "").includes(normalizeString(fact.partOf));

  const stated = reading.choiceGroups?.find((item) => item.name === group);
  const take = stated?.take ?? 1;

  const hasFixedPick = (expected: string[]) =>
    (stated?.fixedPicks ?? []).some(
      (pick) =>
        pick.length === expected.length &&
        expected.every((name) =>
          pick.some((option) => normalizeString(option).includes(normalizeString(name))),
        ),
    );

  return (
    Boolean(group) &&
    groups.size === 1 &&
    options.every((option) => isInside(option)) &&
    (fact.take === undefined || take === fact.take) &&
    (fact.fewest === undefined || stated?.fewest === fact.fewest) &&
    (fact.fixedPicks ?? []).every((pick) => hasFixedPick(pick))
  );
}

const SHARE_TOLERANCE = 0.02;

function hasFormat({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "format" }>;
  reading: Reading;
}): boolean {
  return reading.formats.some(
    (format) =>
      format.kind === fact.format &&
      (fact.entry === undefined || format.entry?.kind === fact.entry) &&
      (fact.partialCredit === undefined || format.partialCredit === fact.partialCredit) &&
      (fact.select === undefined || format.select === fact.select) &&
      (fact.share === undefined ||
        (typeof format.share === "number" &&
          Math.abs(format.share - fact.share) <= SHARE_TOLERANCE)),
  );
}

const MOCK_FACT_KINDS = [
  "adaptive",
  "breakAfter",
  "session",
  "sharedClock",
  "writtenTask",
  "writtenTasks",
  "writtenTest",
  "finalShare",
  "listeningParts",
  "markingRow",
  "scale",
  "scoredPart",
  "scoring",
  "section",
  "timeLimit",
  "tools",
  "totalMinimum",
  "wrongPenalty",
] as const;

type MockFact = Extract<ExpectedFact, { kind: (typeof MOCK_FACT_KINDS)[number] }>;

function isMockFact(fact: ExpectedFact): fact is MockFact {
  return MOCK_FACT_KINDS.some((kind) => kind === fact.kind);
}

const SCORING_FACT_KINDS = [
  "finalShare",
  "markingRow",
  "scale",
  "scoredPart",
  "scoring",
  "totalMinimum",
  "wrongPenalty",
] as const;

type ScoringFact = Extract<MockFact, { kind: (typeof SCORING_FACT_KINDS)[number] }>;

function isScoringFact(fact: MockFact): fact is ScoringFact {
  return SCORING_FACT_KINDS.some((kind) => kind === fact.kind);
}

const PENALTY_TOLERANCE = 0.01;

type Scoring = NonNullable<Reading["mock"]>["scoring"];

function toWords(name: string): string[] {
  return normalizeString(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Whole words, so "Paper I" never matches "Paper II". */
function namesPart({ name, names }: { name: string | null; names: readonly string[] }): boolean {
  const words = toWords(name ?? "");

  return names.some((alternative) => {
    const wanted = toWords(alternative);

    return words.some((_, start) => wanted.every((word, offset) => words[start + offset] === word));
  });
}

function isSameMinimum(read: PointsMinimum | null | undefined, wanted: PointsMinimum | null) {
  return wanted === null
    ? !read
    : read?.unit === wanted.unit && Math.abs(read.value - wanted.value) < PENALTY_TOLERANCE;
}

function countRowQuestions({ part, scoring }: { part: string; scoring: Scoring | null }) {
  return (scoring?.marking ?? [])
    .filter((row) => row.part === part)
    .reduce((sum, row) => sum + (row.questions ?? 0), 0);
}

function hasScoredPart({
  fact,
  scoring,
}: {
  fact: Extract<ExpectedFact, { kind: "scoredPart" }>;
  scoring: Scoring | null;
}): boolean {
  return (scoring?.parts ?? []).some(
    (part) =>
      namesPart({ name: part.name, names: fact.part }) &&
      (fact.maxPoints === undefined || part.maxPoints === fact.maxPoints) &&
      (fact.minimum === undefined || isSameMinimum(part.minimum, fact.minimum)) &&
      (fact.qualifying === undefined || part.qualifying === fact.qualifying) &&
      (fact.questions === undefined ||
        part.questions === fact.questions ||
        countRowQuestions({ part: part.name, scoring }) === fact.questions),
  );
}

function hasMarkingRow({
  fact,
  scoring,
}: {
  fact: Extract<ExpectedFact, { kind: "markingRow" }>;
  scoring: Scoring | null;
}): boolean {
  const penalty = scoring?.wrongPenalty ?? null;

  return (scoring?.marking ?? []).some(
    (row) =>
      (fact.part.length === 0 || namesPart({ name: row.part, names: fact.part })) &&
      row.points === fact.points &&
      (fact.wrongPoints === undefined ||
        Math.abs(
          (getMarkingPenalty(row) ?? penalty ?? 0) -
            (getMarkingPenalty({ points: fact.points, wrongPoints: fact.wrongPoints }) ?? 0),
        ) < PENALTY_TOLERANCE),
  );
}

function hasFinalShare({
  fact,
  scoring,
}: {
  fact: Extract<ExpectedFact, { kind: "finalShare" }>;
  scoring: Scoring | null;
}): boolean {
  return (scoring?.finalShares ?? []).some(
    (share) =>
      share.parts.length === fact.parts.length &&
      fact.parts.every((name) =>
        share.parts.some((part) => namesPart({ name: part, names: [name] })),
      ) &&
      Math.abs(share.share - fact.share) < PENALTY_TOLERANCE,
  );
}

function isPointsFactFound({
  fact,
  scoring,
}: {
  fact: Extract<MockFact, { kind: "finalShare" | "markingRow" | "scoredPart" | "totalMinimum" }>;
  scoring: Scoring | null;
}): boolean {
  switch (fact.kind) {
    case "finalShare":
      return hasFinalShare({ fact, scoring });
    case "markingRow":
      return hasMarkingRow({ fact, scoring });
    case "scoredPart":
      return hasScoredPart({ fact, scoring });
    case "totalMinimum":
      return isSameMinimum(scoring?.totalMinimum, fact.minimum);
    default:
      return false;
  }
}

function isScoringFactFound({
  fact,
  scoring,
}: {
  fact: ScoringFact;
  scoring: NonNullable<Reading["mock"]>["scoring"] | null;
}): boolean {
  switch (fact.kind) {
    case "scoring":
      return scoring?.method === fact.method;
    case "wrongPenalty":
      return scoring?.wrongPenalty === fact.value;
    case "scale":
      return (
        scoring?.scale?.min === fact.min &&
        scoring.scale.max === fact.max &&
        (fact.scores === undefined ||
          isDeepStrictEqual(scoring.scale.table?.scores ?? null, fact.scores))
      );
    case "finalShare":
    case "markingRow":
    case "scoredPart":
    case "totalMinimum":
      return isPointsFactFound({ fact, scoring });
    default:
      return false;
  }
}

function sameValue<T>(wanted: T | undefined, found: T | null | undefined): boolean {
  return wanted === undefined || (found ?? null) === wanted;
}

function drawsOn({
  fact,
  reading,
  task,
}: {
  fact: WrittenTaskFact;
  reading: Reading;
  task: WrittenTask;
}): boolean {
  if (fact.drawsOn === undefined) {
    return true;
  }

  const found = findTaskSubjects({ names: task.subjects ?? [], subjects: reading.subjects });

  if (fact.drawsOn === null) {
    return found.every((subject) => subject.questions === null);
  }

  const wanted = normalizeString(fact.drawsOn);

  const group = reading.subjects.filter((subject) =>
    normalizeString(subject.group ?? "").includes(wanted),
  );

  return (
    group.length > 0 &&
    found.length === group.length &&
    group.every((subject) => found.includes(subject))
  );
}

function hasWrittenTask({ fact, reading }: { fact: WrittenTaskFact; reading: Reading }): boolean {
  return (reading.mock?.sections ?? [])
    .filter((section) => section.kind === "written")
    .flatMap((section) => section.tasks ?? [])
    .some(
      (task) =>
        sameValue(fact.count, task.count) &&
        sameValue(fact.lines, task.lines) &&
        sameValue(fact.points, task.points) &&
        sameValue(fact.handwritten, task.handwritten) &&
        hasGrading(fact, task) &&
        drawsOn({ fact, reading, task }),
    );
}

function hasWrittenTasks({
  fact,
  sections,
}: {
  fact: Extract<ExpectedFact, { kind: "writtenTasks" }>;
  sections: NonNullable<Reading["mock"]>["sections"];
}): boolean {
  const tasks = sections
    .filter((section) => section.kind === "written")
    .flatMap((section) => section.tasks ?? []);

  return (
    tasks.reduce((total, task) => total + task.count, 0) === fact.count &&
    (fact.handwritten === undefined || tasks.every((task) => task.handwritten === fact.handwritten))
  );
}

function hasSharedClock(reading: Reading): boolean {
  const sections = reading.mock?.sections ?? [];

  return sections.some(
    (written) =>
      written.kind === "written" &&
      sections.some(
        (other) =>
          other.kind === "objective" &&
          other.day === written.day &&
          normalizeString(other.name) === normalizeString(written.name),
      ),
  );
}

const CONDITION_FACT_KINDS = ["adaptive", "timeLimit", "tools"] as const;

type ConditionFact = Extract<MockFact, { kind: (typeof CONDITION_FACT_KINDS)[number] }>;

function isConditionFact(fact: MockFact): fact is ConditionFact {
  return CONDITION_FACT_KINDS.some((kind) => kind === fact.kind);
}

/** The exam's conditions as a whole: its clock, what it allows and whether it adapts. */
function isConditionFound({ fact, reading }: { fact: ConditionFact; reading: Reading }): boolean {
  const sections = reading.mock?.sections ?? [];

  switch (fact.kind) {
    case "adaptive":
      return reading.mock?.adaptive === fact.value;
    case "tools":
      return sections.some((section) =>
        normalizeString(section.tools ?? "").includes(normalizeString(fact.mentions)),
      );
    case "timeLimit":
      return (
        reading.mock?.timeLimitMinutes === fact.minutes ||
        sections.some((section) => section.minutes === fact.minutes)
      );
    default:
      return false;
  }
}

function isMockFactFound({ fact, reading }: { fact: MockFact; reading: Reading }): boolean {
  if (isScoringFact(fact)) {
    return isScoringFactFound({ fact, scoring: reading.mock?.scoring ?? null });
  }

  if (isConditionFact(fact)) {
    return isConditionFound({ fact, reading });
  }

  const sections = reading.mock?.sections ?? [];

  switch (fact.kind) {
    case "section":
      return hasSection({ fact, reading });
    case "listeningParts":
      return hasListeningParts({ fact, reading });
    case "breakAfter":
      return sections.some((section) => section.breakAfterMinutes === fact.minutes);
    case "session":
      return sections.some((section) =>
        normalizeString(section.session ?? "").includes(normalizeString(fact.mentions)),
      );
    case "sharedClock":
      return hasSharedClock(reading);
    case "writtenTask":
      return hasWrittenTask({ fact, reading });
    case "writtenTasks":
      return hasWrittenTasks({ fact, sections });
    case "writtenTest":
      return sections.some(
        (section) =>
          section.kind === "written" &&
          normalizeString(section.name).includes(normalizeString(fact.name)) &&
          (section.tasks ?? []).length >= fact.tasks,
      );
    default:
      return false;
  }
}

/** Math, a worked example or a "term: explanation" line is a line of notes, not an idea's name. */
const COPIED_LINE = /[$\\=]|^ex(?:emplo)?\b|:\s*\S/iu;

const isCopiedLine = (topic: string) => COPIED_LINE.test(topic);

const isTitleOf = ({ name, topic }: { name: string; topic: string }) =>
  normalizeString(toMaterialTopicName(topic)) === normalizeString(toMaterialTopicName(name));

function hasQuestionCount({
  fact,
  reading,
}: {
  fact: Extract<ExpectedFact, { kind: "questionCount" }>;
  reading: Reading;
}): boolean {
  return fact.in === "mock"
    ? reading.mock?.totalQuestions === fact.value
    : getQuestionTotals(reading).includes(fact.value);
}

function isFactFound({ fact, reading }: { fact: ExpectedFact; reading: Reading }): boolean {
  if (isMockFact(fact)) {
    return isMockFactFound({ fact, reading });
  }

  switch (fact.kind) {
    case "date":
      return reading.dates.some(
        (date) => date.date === fact.date && (!fact.dateKind || date.kind === fact.dateKind),
      );
    case "questionCount":
      return hasQuestionCount({ fact, reading });
    case "subject":
      return reading.subjects.some(
        (subject) =>
          (fact.exact
            ? normalizeString(subject.name) === normalizeString(fact.name)
            : normalizeString(subject.name).includes(normalizeString(fact.name))) &&
          (fact.questions === undefined || subject.questions === fact.questions) &&
          isSatBy({ onlyFor: fact.onlyFor, subject }) &&
          (!fact.compulsory || !subject.choiceGroup),
      );
    case "noSubject":
      return !reading.subjects.some(
        (subject) => normalizeString(subject.name) === normalizeString(fact.name),
      );
    case "topic":
      return findTopicSubjects({ fact, reading })
        .flatMap((subject) => subject.topics)
        .some((topic) => normalizeString(topic) === normalizeString(fact.topic));
    case "shortTopics":
      return reading.subjects.every(
        (subject) =>
          !subject.topics.some(
            (topic) => isCopiedLine(topic) || isTitleOf({ name: subject.name, topic }),
          ),
      );
    case "group":
      return normalizeString(findSubject({ name: fact.subject, reading })?.group ?? "").includes(
        normalizeString(fact.group),
      );
    case "subjectGroups":
      return hasSubjectGroups({ fact, reading });
    case "choice":
      return hasChoice({ fact, reading });
    case "noChoice":
      return reading.subjects.every((subject) => !subject.choiceGroup);
    case "groupedSubjects":
      return hasGroupedSubjects({ fact, reading });
    case "domains":
      return hasDomains({ fact, reading });
    case "format":
      return hasFormat({ fact, reading });
    case "noFormat":
      return reading.formats.every((format) => format.kind !== fact.format);
    case "testedLanguage":
      return reading.testedLanguage === fact.language;
    case "oneDatePerCandidate":
      return reading.oneDatePerCandidate === fact.value;
    default:
      return false;
  }
}

function fromExtraction(output: ExtractionEvalOutput): Reading {
  const shares = getFormatShares(
    output.formats.map((format) => ({
      count: format.count ?? null,
      kind: format.kind,
      sections: format.sections,
    })),
  );

  return {
    ...output,
    choiceGroups: (output.choiceGroups ?? []).map((group) => ({
      ...group,
      fixedPicks: (group.fixedPicks ?? []).map((pick) => pick.options),
    })),
    formats: output.formats.map((format, index) => ({ ...format, share: shares[index] })),
    oneDatePerCandidate: output.edition.oneDatePerCandidate,
    questionCount: output.edition.questionCount,
    // Where the share read finds a part's domains is decided on the checked reading.
    shareSubjects: listShareSubjects(output.kept),
    testedLanguage: output.testedLanguage?.language ?? null,
  };
}

function fromKept({ kept }: ExtractionEvalOutput): Reading {
  return {
    choiceGroups: kept.structure.choiceGroups,
    dates: kept.edition.dates,
    formats: kept.structure.formats,
    mock: kept.structure.mock,
    oneDatePerCandidate: kept.edition.oneDatePerCandidate ?? false,
    questionCount: kept.edition.questionCount,
    shareSubjects: listShareSubjects(kept),
    subjects: kept.structure.subjects,
    testedLanguage: kept.structure.testedLanguage?.language ?? null,
  };
}

function parseOutput(output: string): ExtractionEvalOutput | null {
  try {
    return JSON.parse(output) as ExtractionEvalOutput;
  } catch {
    return null;
  }
}

function describeFact(fact: ExpectedFact): string {
  return JSON.stringify(fact);
}

function checkReading({
  expected,
  parsed,
}: {
  expected?: ExtractionExpected;
  parsed: ExtractionEvalOutput;
}) {
  const { structure } = parsed.kept;
  const problems = listOpenProblems({ problems: parsed.reading?.problems ?? [], structure });

  const omissions = problems.flatMap((problem) => {
    if (problem.kind === "unconfirmed") {
      return [];
    }

    if (isContradiction(problem)) {
      return [JSON.stringify(problem)];
    }

    if (problem.kind === "missingSubject") {
      const name = normalizeString(problem.name);

      const excluded = expected?.facts.some(
        (fact) => fact.kind === "noSubject" && normalizeString(fact.name) === name,
      );

      const taught = structure.subjects.some((subject) =>
        subject.topics.some((topic) => normalizeString(topic).replace(/^\d+[. ]+/u, "") === name),
      );

      return excluded || taught ? [] : [problem.name];
    }

    if (problem.kind === "missingCount") {
      const name = normalizeString(problem.subject);

      const held = structure.mock?.sections.some(
        (section) =>
          normalizeString(section.name).includes(name) &&
          (section.questions === problem.questions ||
            section.tasks?.reduce((total, task) => total + task.count, 0) === problem.questions),
      );

      return held || problem.citation.sourceId === expected?.separateTests
        ? []
        : [`${problem.subject} (${problem.questions})`];
    }

    return [];
  });

  const warnings = problems.flatMap((problem) =>
    problem.kind === "unconfirmed" ? [problem.subject ?? problem.part] : [],
  );

  return { omissions, warnings };
}

const scoreExtraction: TaskScorer<ExtractionExpected> = ({ output, testCase }) => {
  const parsed = parseOutput(output);

  if (!parsed?.kept) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const facts = testCase.expected?.facts ?? [];
  const usable = testCase.expected?.usable;
  const missing = (reading: Reading) => facts.filter((fact) => !isFactFound({ fact, reading }));
  const dropped = missing(fromKept(parsed));
  const unread = missing(fromExtraction(parsed));

  const isUsable = isUsableBlueprint({
    content: parsed.kept,
    shared: !testCase.userInput.material,
  });

  const usableWrong = usable !== undefined && isUsable !== usable;
  const expectedCount = facts.length + (usable === undefined ? 0 : 1);
  const right = expectedCount - dropped.length - (usableWrong ? 1 : 0);
  const factShare = expectedCount === 0 ? 1 : right / expectedCount;
  const { found, total } = parsed.passageCheck;
  const passageShare = total === 0 ? 0 : found / total;

  const { omissions, warnings } = checkReading({ expected: testCase.expected, parsed });

  const conclusion = [
    `Facts kept ${facts.length - dropped.length}/${facts.length} (read ${facts.length - unread.length})`,
    `passages found ${found}/${total}`,
    parsed.reading && `problems left ${omissions.length}`,
    omissions.length > 0 && `Unresolved reading: ${omissions.join(", ")}`,
    warnings.length > 0 && `Unconfirmed: ${warnings.join(", ")}`,
    dropped.length > 0 ? `missing: ${dropped.map((fact) => describeFact(fact)).join("; ")}` : "",
    usableWrong
      ? `research would ${isUsable ? "store" : "not store"} it as the exam's blueprint`
      : "",
  ]
    .filter(Boolean)
    .join(". ");

  const score = MIN_SCORE + SCORE_RANGE * (FACT_WEIGHT * factShare + PASSAGE_WEIGHT * passageShare);
  return createFixedScore({ conclusion, score: omissions.length > 0 ? Math.min(score, 8) : score });
};

export const extractExamBlueprintTask: Task<
  ExtractionEvalInput,
  ExtractionEvalOutput,
  ExtractionExpected
> = {
  description:
    "Extract an exam blueprint from real notices, every fact quoting its passage and surviving both citation checks",
  generate: generateExtraction,
  id: "extract-exam-blueprint",
  name: "Extract exam blueprint",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code stores the exam's blueprint, which planning and items use",
    reason: "A fact left out is lost to every learner of the exam",
    waits: "A learner waits on a new exam; refreshes run in the background",
  },
  score: scoreExtraction,
  testCases: TEST_CASES,
};
