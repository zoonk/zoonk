import { type ItemFormat } from "@zoonk/db";
import { apportion } from "@zoonk/utils/apportion";
import { type ExamStructure, type MarkingRow } from "../../library/exams/blueprint-contract";
import { getMarkingPenalty } from "../../library/exams/marking-penalty";
import {
  getPartMaxPoints,
  getPartPointsPerQuestion,
  getPointsPerQuestion,
} from "../../library/exams/part-points";
import { getStatedSubjectQuestions } from "../../library/exams/subject-questions";
import { findAreaSubject } from "../_utils/match-areas";
import { sumKnown } from "../_utils/sum-known";
import { listCountedSubjects } from "../choices/choice-groups";
import { getWrongPenalty } from "../scoring/mock-scoring";
import { getChoiceFormatKey, getFormatSelection } from "./mock-format-mix";
import { type MockCandidate, type MockPlan, getPlannedItemIds } from "./mock-plan";
import { type ItemMarking, type MockMarking } from "./mock-points-contract";
import {
  getQuestionGroup,
  isWrittenPart,
  listObjectiveSubjectParts,
  namesObjectiveSitting,
} from "./written-subject";

type Subject = ExamStructure["subjects"][number];
type Scoring = NonNullable<ExamStructure["mock"]>["scoring"];
type PlannedItem = Pick<MockCandidate, "area" | "itemFormat" | "itemId" | "format">;
type SeatedItem = PlannedItem & { part?: string };
type MarkedParts = MockMarking["parts"];

const PART_SPECIFICITY = 4;

const POINTS_METHODS = new Set<Scoring["method"]>(["raw", "wrongCancelsRight"]);

const ROW_FORMATS: Partial<Record<ItemFormat, MarkingRow["format"]>> = {
  multipleChoice: "multipleChoice",
  numeric: "numeric",
  trueFalse: "trueFalse",
  typed: "shortAnswer",
};

type AskedSubject = { home: string | null; part: string | null; subject: Subject };

function toAsked({ structure, subject }: { structure: ExamStructure; subject: Subject }) {
  const home = getQuestionGroup({ structure, subject });
  return { home, part: home, subject };
}

function rankPart({ asked, row }: { asked: AskedSubject | undefined; row: MarkingRow }) {
  if (row.part === null) {
    return 0;
  }

  if (asked?.part === asked?.home && row.part === asked?.subject.name) {
    return 2;
  }

  return row.part === asked?.part ? 1 : null;
}

/** The most specific row wins: the subject's own name, then its group, then the whole exam. */
function rankRow({
  asked,
  format,
  selection,
  row,
}: {
  asked: AskedSubject | undefined;
  format: MarkingRow["format"];
  selection: string;
  row: MarkingRow;
}): number | null {
  const partRank = rankPart({ asked, row });

  if (partRank === null || (row.format !== null && row.format !== format)) {
    return null;
  }

  const choiceKey =
    row.format === "multipleChoice" && row.select !== undefined && row.select !== null
      ? getChoiceFormatKey(row.select)
      : null;

  if (choiceKey !== null && selection !== choiceKey) {
    return null;
  }

  const selectionRank = choiceKey === null ? 0 : 1;

  return partRank * PART_SPECIFICITY + (row.format === null ? 0 : 2) + selectionRank;
}

function findRows({
  asked,
  format,
  selection,
  rows,
}: {
  asked: AskedSubject | undefined;
  format: MarkingRow["format"];
  selection: string;
  rows: readonly MarkingRow[];
}): MarkingRow[] {
  const ranked = rows.flatMap((row) => {
    const rank = rankRow({ asked, format, row, selection });
    return rank === null ? [] : [{ rank, row }];
  });

  const best = Math.max(-1, ...ranked.map((entry) => entry.rank));
  return ranked.filter((entry) => entry.rank === best).map((entry) => entry.row);
}

/** Rows that share a part and format split their items by the notice's counts, in its order. */
function fillRows<T>({ items, rows }: { items: readonly T[]; rows: readonly MarkingRow[] }) {
  const [first] = rows;

  if (rows.length <= 1 || rows.some((row) => row.questions === null)) {
    return items.map((item) => ({ item, row: first }));
  }

  const counts = apportion({ total: items.length, weights: rows.map((row) => row.questions ?? 0) });

  const ends = counts.map((_, index) =>
    counts.slice(0, index + 1).reduce((sum, count) => sum + count, 0),
  );

  return items.map((item, position) => ({
    item,
    row: rows[ends.findIndex((end) => position < end)] ?? first,
  }));
}

function findPart({ asked, parts }: { asked: AskedSubject | undefined; parts: MarkedParts }) {
  if (!asked) {
    return null;
  }

  if (asked.part !== asked.home) {
    return asked.part;
  }

  const keys = [asked.part, asked.subject.name];

  return (
    keys.find((key) => parts.some((part) => part.name === key)) ?? asked.part ?? asked.subject.name
  );
}

function markItems({
  items,
  parts,
  structure,
}: {
  items: readonly SeatedItem[];
  parts: MarkedParts;
  structure: ExamStructure;
}): Record<string, ItemMarking> {
  const rows = structure.mock?.scoring.marking ?? [];
  const wrongPenalty = getWrongPenalty(structure);
  const areas = [...new Set(items.flatMap((item) => item.area ?? []))];

  const subjects = new Map(
    areas.flatMap((area) => {
      const subject = findAreaSubject({ area, structure });
      return subject ? [[area, toAsked({ structure, subject })]] : [];
    }),
  );

  const matched = items.map((item) => {
    const subject = item.area ? subjects.get(item.area) : undefined;
    const asked = item.part && subject ? { ...subject, part: item.part } : subject;

    const found = findRows({
      asked,
      format: ROW_FORMATS[item.itemFormat] ?? null,
      rows,
      selection: getFormatSelection(item.format ?? null),
    });

    return { found, item, part: asked ? findPart({ asked, parts }) : (item.part ?? null) };
  });

  const groups = Map.groupBy(matched, (entry) =>
    entry.found.map((row) => rows.indexOf(row)).join(","),
  );

  return Object.fromEntries(
    [...groups.values()].flatMap((group) =>
      fillRows({ items: group, rows: group[0]?.found ?? [] }).map(({ item, row }) => [
        item.item.itemId,
        {
          part: item.part,
          points:
            row?.points ??
            (item.part ? getPartPointsPerQuestion({ name: item.part, structure }) : null) ??
            1,
          wrongPenalty: (row ? getMarkingPenalty(row) : null) ?? wrongPenalty,
        },
      ]),
    ),
  );
}

function getExamMaxPoints({
  rows,
  scoring,
  structure,
}: {
  rows: readonly MarkingRow[];
  scoring: Scoring;
  structure: ExamStructure;
}): number | null {
  const qualifying = new Set(
    (scoring.parts ?? []).flatMap((part) => (part.qualifying ? [part.name] : [])),
  );

  const counted = rows.filter((row) => row.part === null || !qualifying.has(row.part));
  const questions = structure.mock?.totalQuestions ?? null;

  if (counted.length > 0 && counted.every((row) => row.questions !== null)) {
    const covered = counted.reduce((sum, row) => sum + (row.questions ?? 0), 0);
    const rowPoints = counted.reduce((sum, row) => sum + (row.questions ?? 0) * row.points, 0);
    const uncovered = qualifying.size === 0 && questions !== null ? questions - covered : 0;

    return rowPoints + Math.max(0, uncovered);
  }

  const points = getPointsPerQuestion(counted);

  return qualifying.size === 0 && questions !== null && points !== null ? questions * points : null;
}

function getTotalMaxPoints({
  parts,
  scoring,
  structure,
}: {
  parts: MarkedParts;
  scoring: Scoring;
  structure: ExamStructure;
}): number | null {
  const counted = parts.filter((part) => part.objective && !part.qualifying);

  const max =
    counted.length > 0
      ? sumKnown(counted.map((part) => part.maxPoints))
      : getExamMaxPoints({ rows: scoring.marking ?? [], scoring, structure });

  return max !== null && max > 0 ? max : null;
}

/**
 * Exams scored by right answers or by net points get points, and so does a scaled exam whose notice
 * states each question's points, since it converts those to its scale. IRT exams keep theirs.
 */
function marksInPoints(scoring: Scoring): boolean {
  return (
    POINTS_METHODS.has(scoring.method) ||
    (scoring.method === "scaled" && (scoring.marking?.length ?? 0) > 0)
  );
}

function toMockMarking({
  items,
  structure,
}: {
  items: readonly SeatedItem[];
  structure: ExamStructure | null;
}): MockMarking | null {
  const scoring = structure?.mock?.scoring;

  if (!structure || !scoring || !marksInPoints(scoring)) {
    return null;
  }

  const rows = scoring.marking ?? [];

  const parts = (scoring.parts ?? []).map((part) => ({
    maxPoints: getPartMaxPoints({ marking: rows, part }),
    minimum: part.minimum,
    name: part.name,
    objective: !isWrittenPart({ name: part.name, structure }),
    qualifying: part.qualifying,
    questions: part.questions,
  }));

  const known = new Set(parts.map(({ name }) => name));

  const placements =
    parts.length > 0
      ? structure.subjects.flatMap((subject) => {
          const asked = toAsked({ structure, subject });

          return listObjectiveSubjectParts({ structure, subject }).flatMap((part) => {
            const name = findPart({ asked: { ...asked, part }, parts });

            if (!name || known.has(name)) {
              return [];
            }

            const questions = getStatedSubjectQuestions({ part, structure, subject });
            const named = namesObjectiveSitting({ part, structure });

            return questions !== null || named || part === asked.home
              ? [{ name, questions, subject }]
              : [];
          });
        })
      : [];

  const missing = [...Map.groupBy(placements, ({ name }) => name)].map(([name, members]) => {
    const places = listCountedSubjects({
      all: structure.subjects,
      choiceGroups: structure.choiceGroups,
      subjects: members.map(({ questions, subject }) => ({ ...subject, questions })),
    });

    const questions = sumKnown(places.map((subject) => subject.questions));

    const part = {
      maxPoints: null,
      minimum: null,
      name,
      objective: true,
      qualifying: false,
      questions: questions === null ? null : Math.round(questions) || null,
    };

    return { ...part, maxPoints: getPartMaxPoints({ marking: rows, part }) };
  });

  const allParts = [...parts, ...missing];

  return {
    items: markItems({ items, parts: allParts, structure }),
    maxPoints: getTotalMaxPoints({ parts: allParts, scoring, structure }),
    parts: allParts,
    totalMinimum: scoring.totalMinimum
      ? { unit: scoring.totalMinimum.unit, value: scoring.totalMinimum.value }
      : null,
  };
}

/** Marks every item the plan may ask, both routes of an adaptive module included. */
export function markPlannedItems({
  candidates,
  plan,
  structure,
}: {
  candidates: readonly PlannedItem[];
  plan: MockPlan;
  structure: ExamStructure | null;
}): { marking: MockMarking } | null {
  const byId = new Map(candidates.map((candidate) => [candidate.itemId, candidate]));

  const items = getPlannedItemIds(plan).flatMap((itemId) => {
    const candidate = byId.get(itemId);
    const part = plan.itemParts?.[itemId];
    return candidate ? [{ ...candidate, ...(part && { part }) }] : [];
  });

  const marking = toMockMarking({ items, structure });

  return marking ? { marking } : null;
}
