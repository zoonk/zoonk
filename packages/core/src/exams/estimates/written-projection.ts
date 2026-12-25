import "server-only";
import { type readLatestWrittenMocks } from "../../learner/facts/written-mocks";
import { type WrittenSample } from "../../learner/facts/written-samples";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getPartMaxPoints } from "../../library/exams/part-points";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { type EstimatedScore } from "../../preparation/estimated-score";
import { namesMatch } from "../_utils/name-match";
import { getWritingDecimals } from "../essays/_utils/writing-decimals";
import { answersWritingTask } from "../essays/_utils/writing-task-basis";
import { canCalibrateWritingTask } from "../essays/writing-rubric-policy";
import { isWrittenSubject } from "../mocks/written-subject";
import {
  calibratedAnswerBounds,
  getCalibratedWritingGrade,
} from "../scoring/calibrated-written-standing";
import { IRT_SCORE_BOUNDS } from "../scoring/irt";
import {
  type WritingRange,
  type WrittenTask,
  listScoringNames,
  nameForScoring,
  scaleWritingRange,
  scoreWrittenParts,
  sumRanges,
  writtenStanding,
} from "../scoring/written-points";
import { type WrittenProjection } from "../scoring/written-points-contract";
import { withMockStanding } from "./written-projection-standing";

const RECENT_PROMPTS = 3;
const POINTS_TOLERANCE = 1e-6;

function equalPoints(first: number, second: number): boolean {
  return Math.abs(first - second) < POINTS_TOLERANCE;
}

type TaskProjection = { bounds: WritingRange | null; range: WritingRange };

/**
 * The task's estimate, the average of its recent independent answers, and where the board's mark
 * likely falls around it: each answer widened by the grader's measured error, as a mock's verdict
 * is, so practice and mocks call the minimum by the same rule.
 */
function projectTask(task: WrittenTask, samples: readonly WrittenSample[]): TaskProjection | null {
  const { points } = task;

  if (points === null) {
    return null;
  }

  const used = new Set<string>();
  const ranges: WritingRange[] = [];
  const bounds: (WritingRange | null)[] = [];

  const eligible = samples.filter(
    ({ answer, numericEligible, prompt }) =>
      numericEligible &&
      answer.conditions.version === "firstDraft" &&
      answersWritingTask({ prompt, task }),
  );

  for (const { answer, itemId, prompt } of eligible) {
    if (answer.grade.kind === "points" && !used.has(itemId)) {
      const factor = (points * task.count) / answer.grade.max;

      const answerBounds = calibratedAnswerBounds(
        getCalibratedWritingGrade({ basis: prompt, grade: answer.grade, observed: answer.grader }),
      );

      used.add(itemId);
      ranges.push(scaleWritingRange(answer.grade.total, factor));
      bounds.push(answerBounds && scaleWritingRange(answerBounds, factor));
    }

    if (ranges.length === RECENT_PROMPTS) {
      break;
    }
  }

  const range = sumRanges(ranges);
  const bound = sumRanges(bounds);

  return (
    range && {
      bounds: bound && scaleWritingRange(bound, 1 / bounds.length),
      range: scaleWritingRange(range, 1 / ranges.length),
    }
  );
}

/**
 * Each written part's estimate and where it likely stands against its minimum: from the last mock
 * when one sat the part, from the practice answers behind the estimate otherwise.
 */
export function projectWrittenParts({
  mocks = [],
  samples,
  structure,
  tasks = listWrittenTasks({ structure }),
}: {
  mocks?: Awaited<ReturnType<typeof readLatestWrittenMocks>>;
  samples: readonly WrittenSample[];
  structure: ExamStructure | null;
  tasks?: ReturnType<typeof listWrittenTasks>;
}) {
  const numeric = new Set(
    tasks.filter((task) => canCalibrateWritingTask(task)).map(({ key }) => key),
  );

  const bySection = Map.groupBy(tasks, ({ section }) => section);

  const projected = new Map(
    tasks.map((task) => [task.key, numeric.has(task.key) ? projectTask(task, samples) : null]),
  );

  const parts = scoreWrittenParts({
    rangeForTask: (task) => projected.get(task.key)?.range ?? null,
    structure,
    tasks,
  });

  return withMockStanding({
    mocks,
    parts: parts.map((part) => ({
      ...part,
      decimals: getWritingDecimals(
        part.max,
        bySection.get(part.name)?.map(({ grading }) => grading),
        part.tasks.map(({ max }) => max ?? 0),
      ),
      scale: part.tasks.every(({ key }) => numeric.has(key))
        ? ("points" as const)
        : ("levels" as const),
      standing: writtenStanding({
        max: part.max,
        minimum: part.minimum,
        range: sumRanges(part.tasks.map(({ key }) => projected.get(key)?.bounds ?? null)),
      }),
    })),
    samples,
    tasks,
  });
}

type ScorePart = { max: number | null; name: string; range: WritingRange | null };
type Part = ScorePart & { objective: boolean };
type Term = { max: number; parts: Part[]; share: number };
type Scoring = NonNullable<ExamStructure["mock"]>["scoring"];

function matchFinalTerms({
  parts,
  shares,
}: {
  parts: readonly Part[];
  shares: NonNullable<Scoring["finalShares"]>;
}): Term[] | null {
  const used = new Set<Part>();

  const terms = shares.map(({ parts: names, share }) => {
    const matched = names.flatMap(
      (name) => parts.find((part) => namesMatch(part.name, name)) ?? [],
    );

    if (
      new Set(matched).size !== names.length ||
      matched.some((part) => part.max === null || used.has(part))
    ) {
      return null;
    }

    matched.forEach((part) => used.add(part));
    const max = matched.reduce((sum, part) => sum + (part.max ?? 0), 0);
    return { max, parts: matched, share };
  });

  if (
    terms.some((term) => term === null) ||
    used.size !== parts.length ||
    !equalPoints(
      shares.reduce((sum, term) => sum + term.share, 0),
      1,
    )
  ) {
    return null;
  }

  return terms.filter((term) => term !== null);
}

function finalMaximum({
  scale,
  terms,
}: {
  scale: Scoring["scale"];
  terms: readonly Term[];
}): number | null {
  if (scale?.fromPercent) {
    return scale.max;
  }

  const first = terms[0];
  const implied = first && first.max / first.share;

  const additive =
    implied !== undefined && terms.every((term) => equalPoints(term.max / term.share, implied));

  if (!additive || !scale) {
    return additive ? implied : null;
  }

  return scale.min === 0 && equalPoints(scale.max, implied) ? scale.max : null;
}

function combine({
  objective,
  objectives,
  parts,
  structure,
}: {
  objective: WritingRange | null;
  objectives: readonly Omit<ScorePart, "range">[];
  parts: readonly ScorePart[];
  structure: ExamStructure;
}): Pick<WrittenProjection, "combined" | "max"> {
  const scoring = structure.mock?.scoring;
  const scales = scoring?.scale ?? null;

  const terms = matchFinalTerms({
    parts: [
      ...objectives.map((part) => ({ ...part, objective: true, range: null })),
      ...parts.map((part) => ({ ...part, objective: false })),
    ],
    shares: scoring?.finalShares ?? [],
  });

  const max = terms && finalMaximum({ scale: scales, terms });

  if (max === null || !terms) {
    return { combined: null, max: null };
  }

  const linear = scales?.fromPercent;

  const objectiveWeights = terms.flatMap((term) =>
    term.parts.some((part) => part.objective) ? [term.share / term.max] : [],
  );

  const firstWeight = objectiveWeights[0] ?? 0;
  const canUseObjective = objectiveWeights.every((weight) => equalPoints(weight, firstWeight));

  const writtenRanges = terms.flatMap((term) =>
    term.parts
      .filter((part) => !part.objective)
      .map((part) => part.range && scaleWritingRange(part.range, term.share / term.max)),
  );

  const range = sumRanges([
    ...(objectives.length > 0
      ? [objective && canUseObjective ? scaleWritingRange(objective, firstWeight) : null]
      : []),
    ...writtenRanges,
  ]);

  if (!range) {
    return { combined: null, max };
  }

  if (linear && scales) {
    const toScale = (share: number) =>
      Math.min(scales.max, Math.max(scales.min, linear.base + share * 100 * linear.perPercent));

    return { combined: { high: toScale(range.high), low: toScale(range.low) }, max };
  }

  return { combined: scaleWritingRange(range, max), max };
}

type ObjectiveEstimate = EstimatedScore & {
  source: NonNullable<WrittenProjection["objectiveSource"]>;
};

function objectiveScore(
  objective: ObjectiveEstimate | null,
  objectives: readonly { maxPoints: number | null }[],
) {
  const objectiveMax =
    objectives.length > 0 && objectives.every((part) => part.maxPoints !== null)
      ? objectives.reduce((sum, part) => sum + (part.maxPoints ?? 0), 0)
      : null;

  if (!objective) {
    return { objective: null, objectiveMax };
  }

  const objectiveRange =
    objective.scale === "percent" && objectiveMax !== null
      ? scaleWritingRange(objective, objectiveMax / 100)
      : { high: objective.high, low: objective.low };

  const scaleMax = objective.scale === "irt" ? IRT_SCORE_BOUNDS.max : null;
  const max = objective.scale === "percent" ? objectiveMax : scaleMax;

  return {
    objective: objectiveRange,
    objectiveMax: max,
    ...(max === null && { objectiveScale: objective.scale }),
    objectiveSource: objective.source,
  };
}

export function projectWritten({
  mocks = [],
  objective,
  samples,
  structure,
}: {
  mocks?: Awaited<ReturnType<typeof readLatestWrittenMocks>>;
  objective: ObjectiveEstimate | null;
  samples: readonly WrittenSample[];
  structure: ExamStructure;
}): WrittenProjection | null {
  const parts = projectWrittenParts({ mocks, samples, structure });

  if (parts.length === 0) {
    return null;
  }

  const scoring = structure.mock?.scoring;

  const scoringNames = listScoringNames(structure);

  const writtenNames = [
    ...nameForScoring({ names: scoringNames.parts, parts, structure }).map(({ name }) => name),
    ...structure.subjects
      .filter((subject) => isWrittenSubject({ structure, subject }))
      .map((subject) => subject.name),
  ];

  const objectives = (scoring?.parts ?? [])
    .filter((part) => !part.qualifying && !writtenNames.some((name) => namesMatch(part.name, name)))
    .map((part) => ({
      ...part,
      maxPoints: getPartMaxPoints({ marking: scoring?.marking ?? [], part }),
    }));

  const shown = objectiveScore(objective, objectives);

  const overall =
    objective !== null && objective.scale !== "percent"
      ? { combined: null, max: null }
      : combine({
          objective:
            shown.objectiveMax !== null && objective?.source === "full" ? shown.objective : null,
          objectives: objectives.map((part) => ({ max: part.maxPoints, name: part.name })),
          parts: nameForScoring({ names: scoringNames.shares, parts, structure }),
          structure,
        });

  return { ...overall, ...shown, parts };
}
