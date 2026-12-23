import { type BrandExplorer } from "@zoonk/ai/tasks/brands/write-brand-explorer";
import { type FormulaModelContent } from "../../library/activities/activity-templates";
import { validateExploreActivity } from "../../library/activities/validate-activity";
import { MAX_BARS, MAX_BAR_LABEL, MAX_STOPS } from "./page-limits";

const MIN_STOPS = 3;
/** A bar whose length barely moves shows nothing on a phone. */
const MIN_VISIBLE_CHANGE = 15;

const DRAWING = { height: 200, width: 320 };
const LABEL_SIZE = 14;
const LABEL_GAP = 8;
const BAR_HEIGHT = 44;
const EDGE = 2;
/** An empty bar keeps a sliver, so its place never looks missing. */
const EMPTY_WIDTH = 4;

const CONTROL = "stop";
const NUMBERS = /\p{Nd}+/gu;
const MONEY_OR_SHARE = /[%\p{Sc}]/u;

/** What a person editing the piece can put right; `other` is what its form doesn't let them do. */
export type ExplorerMistake = "figure" | "other" | "repeat" | "still";

type ExplorerProblem = { mistake: ExplorerMistake; text: string };

type ExplorerResult =
  | { content: FormulaModelContent; ok: true }
  | { mistake: ExplorerMistake; ok: false; problems: string[] };

function changesEnough(levels: readonly number[]): boolean {
  return Math.max(...levels) - Math.min(...levels) >= MIN_VISIBLE_CHANGE;
}

/** A stop may be a number people say ("Every 2 weeks") and its sentence may repeat it. */
function statesFigure(says: string, stop: string): boolean {
  return (says.match(NUMBERS) ?? []).some((number) => !stop.includes(number));
}

function hasRepeats(values: readonly string[]): boolean {
  return new Set(values.map((value) => value.toLowerCase())).size < values.length;
}

/** What the drawing can't show, or shouldn't: a figure here would read as the company's own. */
function listExplorerProblems(explorer: BrandExplorer): ExplorerProblem[] {
  const { bars, control, says, start, subject, title } = explorer;
  const { stops } = control;
  const labels = bars.map((bar) => bar.label);
  const levels = bars.flatMap((bar) => bar.levels);
  const words = [title, subject, control.label, ...stops, ...labels, ...says];

  const mistakes = {
    figure: [
      [title, ...labels, ...says].some((word) => MONEY_OR_SHARE.test(word)) &&
        "No prices or percentages",
      says.some((line, stop) => statesFigure(line, stops[stop] ?? "")) &&
        "A sentence states a figure",
    ],
    other: [
      (stops.length < MIN_STOPS || stops.length > MAX_STOPS) &&
        `The control needs ${MIN_STOPS} or ${MAX_STOPS} stops`,
      says.length !== stops.length && "Every stop needs its sentence",
      (bars.length === 0 || bars.length > MAX_BARS) && `Draw 1 to ${MAX_BARS} bars`,
      bars.some((bar) => bar.levels.length !== stops.length) &&
        "Every bar needs a level at every stop",
      levels.some((level) => !(level >= 0 && level <= 100)) && "A level runs from 0 to 100",
      !stops[start] && "It opens on one of its stops",
      words.some((word) => word === "") && "Every label needs words",
      labels.some((label) => label.length > MAX_BAR_LABEL) && "A bar's label doesn't fit",
    ],
    repeat: [
      (hasRepeats(stops) || hasRepeats(labels) || hasRepeats(says)) &&
        "Every stop, bar and sentence reads differently",
    ],
    still: [!bars.some((bar) => changesEnough(bar.levels)) && "No bar visibly changes"],
  };

  return (["other", "repeat", "figure", "still"] as const).flatMap((mistake) =>
    mistakes[mistake].flatMap((text) => (text ? [{ mistake, text }] : [])),
  );
}

/** A bar's length at each stop, as a formula of the control: straight lines between the stops. */
function levelFormula(levels: readonly number[]): string {
  const [first = 0, ...rest] = levels;

  const steps = rest.map((level, index) => {
    const change = level - (levels[index] ?? 0);
    return `(${change}) * min(1, max(0, ${CONTROL} - ${index}))`;
  });

  return [String(first), ...steps].join(" + ");
}

function drawBar(params: { count: number; index: number; label: string; levels: number[] }) {
  const { count, index, label, levels } = params;
  const row = DRAWING.height / count;
  const block = LABEL_SIZE + LABEL_GAP + BAR_HEIGHT;
  const top = row * index + (row - block) / 2;
  const y = String(top + LABEL_SIZE + LABEL_GAP);
  const full = DRAWING.width - EDGE * 2;
  const height = String(BAR_HEIGHT);
  const x = String(EDGE);

  return [
    {
      kind: "text" as const,
      size: String(LABEL_SIZE),
      text: label,
      tone: "ink" as const,
      x,
      y: String(top + LABEL_SIZE),
    },
    {
      height,
      kind: "rectangle" as const,
      opacity: "0.15",
      tone: "ink" as const,
      width: String(full),
      x,
      y,
    },
    {
      height,
      kind: "rectangle" as const,
      tone: index === 1 ? ("highlight" as const) : ("accent" as const),
      width: `${EMPTY_WIDTH} + ${(full - EMPTY_WIDTH) / 100} * (${levelFormula(levels)})`,
      x,
      y,
    },
  ];
}

/**
 * The explorer as a formula model a page shows on its own, with nothing to answer. Code lays out
 * the bars and writes their formulas from the levels, so a drawing can't break, and the activity
 * validator every lesson passes checks the result.
 */
export function buildExplorerActivity(explorer: BrandExplorer): ExplorerResult {
  const problems = listExplorerProblems(explorer);
  const [first] = problems;

  if (first) {
    return { mistake: first.mistake, ok: false, problems: problems.map(({ text }) => text) };
  }

  const { bars, control, says, start, subject, title } = explorer;

  const checked = validateExploreActivity({
    fields: {
      outputs: [
        {
          formula: CONTROL,
          id: "says",
          label: subject,
          states: says.map((label, value) => ({ label, value })),
        },
      ],
      shapes: {
        alt: [title, ...bars.map((bar) => bar.label)].join(". "),
        items: bars.flatMap((bar, index) => drawBar({ ...bar, count: bars.length, index })),
      },
      variables: [
        {
          choices: control.stops.map((label, value) => ({ label, value })),
          initial: start,
          label: control.label,
          max: control.stops.length - 1,
          min: 0,
          name: CONTROL,
          step: 1,
        },
      ],
    },
    template: "formulaModel",
  });

  if (checked.ok && checked.content.template === "formulaModel") {
    return { content: checked.content, ok: true };
  }

  return {
    mistake: "other",
    ok: false,
    problems: checked.ok ? [] : checked.issues.map((found) => `${found.path}: ${found.message}`),
  };
}
