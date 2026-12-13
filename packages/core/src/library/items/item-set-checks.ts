import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type WrittenItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import {
  type ChartVisual,
  type LessonVisual,
  type MapVisual,
  type PlotVisual,
} from "@zoonk/ai/tasks/visuals/visual-schema";
import { wrapBareLatex } from "@zoonk/utils/bare-latex";
import { writtenFractionDigits } from "@zoonk/utils/localized-number";
import { formatWithUnit } from "@zoonk/utils/math-answer";
import { normalizeString, replaceEmDashes, segmentWords } from "@zoonk/utils/string";
import { findPlaceholderText } from "@zoonk/utils/text-flaws";
import { findUnrenderedText } from "@zoonk/utils/unrendered-text";
import { drawWrittenVisual } from "../quality/_utils/drawn-visuals";
import { findUnboundSourceCredit } from "../quality/_utils/source-credit";
import { type DataTables } from "../quality/_utils/table-cells";
import { getChartProblems } from "../quality/_utils/visual-references";
import { normalizeMapVisual } from "../quality/map-visuals";

export const MIN_SET_QUESTIONS = 2;

const WORD_LIMITS = {
  case: { max: 320, min: 60 },
  chart: { max: 120, min: 0 },
  text: { max: 450, min: 90 },
};

function repairQuotable(text: string): string {
  return wrapBareLatex({ layout: "blocks", text: replaceEmDashes(text) });
}

function repairVisual({
  language,
  visual,
}: {
  language: string;
  visual: WrittenItemSet["visual"];
}): WrittenItemSet["visual"] {
  return visual?.kind === "map" ? normalizeMapVisual({ language, visual }) : visual;
}

export function repairWrittenItemSet({
  language,
  set,
}: {
  language: string;
  set: WrittenItemSet;
}): WrittenItemSet {
  const kind = set.visual ? "chart" : set.kind;

  return {
    ...set,
    kind,
    questions: set.questions.map((question) => ({
      ...question,
      evidence: repairQuotable(question.evidence),
    })),
    text: repairQuotable(set.text),
    title: set.title === null ? null : replaceEmDashes(set.title),
    visual: repairVisual({ language, visual: set.visual }),
  };
}

export type DrawnItemSet = Omit<WrittenItemSet, "visual"> & { visual: LessonVisual | null };

/** A stimulus that names a source it wasn't drawn from, or cells it can't draw, fails the set. */
export function drawWrittenItemSet({ set, tables }: { set: WrittenItemSet; tables: DataTables }): {
  problems: string[];
  set: DrawnItemSet;
  table: ConfirmedDataTable | null;
} {
  if (!set.visual) {
    return { problems: [], set: { ...set, visual: null }, table: null };
  }

  const drawn = drawWrittenVisual({ tables, visual: set.visual });

  return { problems: drawn.problems, set: { ...set, visual: drawn.visual }, table: drawn.table };
}

function normalizeEvidence(text: string): string {
  return normalizeString(text).replace(/[.…]+$/u, "");
}

function checkStimulus({ language, set }: { language: string; set: DrawnItemSet }): string[] {
  const words = segmentWords(set.text).length;
  const limits = WORD_LIMITS[set.kind];

  return [
    set.kind === "chart" && !set.visual && "A chart set has no chart.",
    set.visual ? getChartProblems({ language, visual: set.visual }) : [],
    findUnboundSourceCredit({ texts: [set.title ?? "", set.text], visual: set.visual }),
    set.kind !== "chart" && findPlaceholderText(set.text),
    words < limits.min && `The ${set.kind} has ${words} words, fewer than ${limits.min}.`,
    words > limits.max && `The ${set.kind} has ${words} words, more than ${limits.max}.`,
    findUnrenderedText({ layout: "blocks", text: set.text }),
  ]
    .flat()
    .filter((problem) => typeof problem === "string");
}

function getVisibleChartLabels(visual: ChartVisual | PlotVisual): (string | null)[] {
  const legendNames = visual.series.length > 1 ? visual.series.map(({ name }) => name) : [];

  if (visual.kind === "plot") {
    return [
      visual.title,
      visual.xLabel,
      visual.yLabel,
      ...visual.references.map(({ label }) => label),
      ...visual.series.flatMap(({ points }) => points.map(({ label }) => label)),
      ...legendNames,
    ];
  }

  return [
    visual.title,
    visual.categoryLabel,
    visual.valueLabel,
    ...visual.categories,
    ...legendNames,
    ...visual.categories.flatMap((category) => legendNames.map((name) => `${category}, ${name}`)),
  ];
}

function formatNumbers({ language, value }: { language: string; value: number }): string[] {
  return [...new Set([String(value), value.toLocaleString(language)])];
}

function getVisibleMapLabels({
  language,
  visual,
}: {
  language: string;
  visual: MapVisual;
}): string[] {
  const regions = visual.classes.flatMap((item) => item.regions);

  const valued = regions.flatMap((region) =>
    region.value === null
      ? []
      : [
          ...formatNumbers({ language, value: region.value }).flatMap((number) => [
            number,
            `${number}${visual.unit ?? ""}`,
            `${number} ${visual.unit ?? ""}`,
          ]),
          formatWithUnit({
            locale: language,
            maximumFractionDigits: writtenFractionDigits(region.value),
            unit: visual.unit,
            value: region.value,
          }),
        ].flatMap((shown) => [
          `${region.name} ${shown}`,
          `${region.name}: ${shown}`,
          `${region.name}, ${shown}`,
          `${region.name} (${shown})`,
        ]),
  );

  return [
    ...visual.classes.map((item) => item.label),
    ...regions.map((region) => region.name),
    ...valued,
  ];
}

function quotesLabel({
  labels,
  quoted,
}: {
  labels: readonly (string | null)[];
  quoted: string;
}): boolean {
  return (
    quoted.length > 0 &&
    labels.some((label) => label !== null && normalizeEvidence(repairQuotable(label)) === quoted)
  );
}

function hasEvidence({
  evidence,
  language,
  set,
}: {
  evidence: string;
  language: string;
  set: DrawnItemSet;
}): boolean {
  const visual = set.visual;
  const quoted = normalizeEvidence(evidence);

  if (visual?.kind === "map") {
    return quotesLabel({ labels: getVisibleMapLabels({ language, visual }), quoted });
  }

  if (visual?.kind === "plot" || visual?.kind === "chart") {
    return quotesLabel({ labels: getVisibleChartLabels(visual), quoted });
  }

  if (visual?.kind === "timeline") {
    const labels = visual.events.flatMap(({ date, detail, label }) => [date, label, detail]);
    return quotesLabel({ labels, quoted });
  }

  return quoted.length > 0 && normalizeString(set.text).includes(quoted);
}

function checkQuestion({
  language,
  question,
  set,
  skillCount,
}: {
  language: string;
  question: WrittenItemSet["questions"][number];
  set: DrawnItemSet;
  skillCount: number;
}): string[] {
  return [
    (question.skill < 1 || question.skill > skillCount) &&
      `Tests skill ${question.skill}, which isn't one of the ${skillCount} skills.`,
    !hasEvidence({ evidence: question.evidence, language, set }) &&
      "Its evidence isn't in the stimulus.",
  ].filter((problem) => typeof problem === "string");
}

export type ItemSetCheck = { questions: string[][]; set: string[] };

export function checkWrittenItemSet({
  language,
  set,
  skillCount,
}: {
  language: string;
  set: DrawnItemSet;
  skillCount: number;
}): ItemSetCheck {
  const questions = set.questions.map((question) =>
    checkQuestion({ language, question, set, skillCount }),
  );

  const passing = questions.filter((problems) => problems.length === 0).length;

  return {
    questions,
    set: [
      ...checkStimulus({ language, set }),
      ...(passing < MIN_SET_QUESTIONS
        ? [`Has ${passing} askable questions, fewer than ${MIN_SET_QUESTIONS}.`]
        : []),
    ],
  };
}
