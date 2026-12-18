import { formatWithUnit } from "@zoonk/utils/math-answer";
import { formatTicks, getChartValueAxis, getPlotAxes } from "@zoonk/utils/plot-scale";
import { mapAsList } from "../quality/map-visuals";
import { type CasePath, listCasePaths } from "../simulations/chapter-case-validate";
import {
  type ChapterCase,
  type ChapterCaseBeat,
  type ChapterCaseMove,
  type ChapterCasePanel,
} from "../steps/contract/chapter-case-content";
import { placeChartUnit } from "../steps/contract/chart-unit";
import { type SituationOperation } from "../steps/contract/simulation-content";
import {
  type ChallengeVisual,
  type ChartVisual,
  type PlotVisual,
} from "../steps/contract/step-contract";

type WrittenPanel = ChapterCasePanel;

function formatPanel(panel: WrittenPanel): string {
  const metrics = panel.metrics.map(
    (metric) => `  - ${metric.label}: ${metric.value}${metric.note ? ` (${metric.note})` : ""}`,
  );

  return [
    `  Panel${panel.title ? ` "${panel.title}"` : ""}:`,
    ...metrics,
    ...(panel.note ? [`  Panel note: ${panel.note}`] : []),
  ].join("\n");
}

function formatCase({
  summary,
  value: written,
}: {
  summary: string[];
  value: ChapterCase;
}): string {
  return [
    `Title: ${written.title}`,
    `Setting: ${written.setting}`,
    `Mission: ${written.mission}`,
    `Deadline: ${written.deadline ?? "none"}`,
    "Team:",
    ...written.team.map(
      (member) =>
        `  - {{${member.id}}}: ${member.role}${member.ai ? " (AI assistant)" : ""}. ${member.expertise}`,
    ),
    "Meters:",
    ...written.meters.map(
      (meter) =>
        `  - ${meter.id} "${meter.label}": starts at ${meter.start}, good when ${meter.goodWhen}`,
    ),
    "Skills:",
    ...written.skills.map((skill) => `  - ${skill.id}: ${skill.name}`),
    "Opening panels:",
    ...written.panels.map((panel) => formatPanel(panel)),
    "Summary card:",
    ...summary.map((idea) => `  - ${idea}`),
  ].join("\n");
}

function formatRoute(choices: CasePath["choices"]): string {
  return choices.length === 0
    ? "the start"
    : choices.map((choice) => `${choice.beat}:${choice.move}`).join(" → ");
}

const CLAMPED_ADD = /^(?:min\((?<up>\d+), \d+ - \w+\)|max\((?<down>-\d+), -\w+\))$/u;

function formatEffect(operation: Extract<SituationOperation, { op: "add" }>): string {
  const { down, up } = CLAMPED_ADD.exec(operation.amount)?.groups ?? {};
  const change = up === undefined ? down : `+${up}`;
  return `${operation.quantity} ${change ?? `+ (${operation.amount})`}`;
}

function nextOf(move: ChapterCaseMove): string {
  const jump = move.ops.findLast((operation) => operation.op === "goto" || operation.op === "end");

  if (jump?.op === "goto") {
    return jump.beat;
  }

  return jump?.op === "end" ? jump.outcome : "the next decision";
}

function formatChoice(choice: ChapterCaseMove): string {
  const effects = choice.ops.flatMap((operation) =>
    operation.op === "add" ? [formatEffect(operation)] : [],
  );

  const jump = choice.timeJump
    ? [
        `    Time jump: ${choice.timeJump.label}`,
        ...(choice.timeJump.panel
          ? [formatPanel(choice.timeJump.panel).replaceAll(/^/gmu, "  ")]
          : []),
      ]
    : [];

  return [
    `  Choice ${choice.id} (graded ${choice.quality}, leads to "${nextOf(choice)}"): ${choice.label}`,
    ...choice.replies.map((reply) => `    {{${reply.from}}} replies: ${reply.text}`),
    ...(effects.length > 0 ? [`    Meters: ${effects.join(", ")}`] : []),
    ...jump,
    ...choice.notes.map(
      (note) =>
        `    Debrief note [${note.kind}, ${note.skill}]: ${note.text}${note.example ? ` Example: ${note.example}` : ""}`,
    ),
  ].join("\n");
}

/** The labels a learner's screen prints beside each tick, in English notation like the rest of the map. */
function quoteTicks(labels: string[]): string {
  return labels.map((label) => `"${label}"`).join(" ");
}

function formatPlot(visual: PlotVisual): string[] {
  const axes = getPlotAxes(visual);
  const xAxis = placeChartUnit({ label: visual.xLabel, unit: visual.xUnit });
  const yAxis = placeChartUnit({ label: visual.yLabel, unit: visual.yUnit });

  const xTicks = formatTicks({
    axis: "x",
    locale: "en",
    ticks: axes.x.ticks,
    unit: xAxis.numberUnit,
  });

  const yTicks = formatTicks({
    axis: "y",
    locale: "en",
    ticks: axes.y.ticks,
    unit: yAxis.numberUnit,
  });

  return [
    `  X axis: ${xAxis.label}`,
    `  Y axis: ${yAxis.label}`,
    `  X tick labels (at most these): ${quoteTicks(xTicks)}`,
    `  Y tick labels: ${quoteTicks(yTicks)}`,
    ...visual.series.map(({ mark, name, points }) => {
      const positions = points.map(
        ({ label, x, y }) => `${label ? `"${label}" ` : ""}(${x}, ${y})`,
      );

      return `  Series "${name}" (${mark}): ${positions.join(", ")}`;
    }),
    ...visual.references.map(({ label, y }) => `  Horizontal reference "${label}": y = ${y}`),
  ];
}

function formatCategoryChart(visual: ChartVisual): string[] {
  const { ticks } = getChartValueAxis(visual);
  const { label, numberUnit } = placeChartUnit({ label: visual.valueLabel, unit: visual.unit });
  const mark = visual.chart === "bar" ? "bar" : "lineWithPoints";
  const tickLabels = formatTicks({ axis: "y", locale: "en", ticks, unit: numberUnit });

  return [
    `  Category axis: ${visual.categoryLabel}`,
    `  Value axis: ${label}`,
    `  Categories: ${visual.categories.join(", ")}`,
    `  Value tick labels (at most these): ${quoteTicks(tickLabels)}`,
    ...visual.series.map(({ name, values }) => {
      const points = values.map((value, index) => `${visual.categories[index]} = ${value}`);

      const labels = values.map((value) =>
        formatWithUnit({ locale: "en", unit: numberUnit, value }),
      );

      return `  Series "${name}" (${mark}): ${points.join(", ")}. Value labels when they fit: ${labels.join(", ")}`;
    }),
  ];
}

function formatVisual(visual: ChallengeVisual): string[] {
  if (visual.kind === "map") {
    const [title, ...classes] = mapAsList({ locale: "en", visual });

    return [
      `  Map: ${title}`,
      ...classes.map((line) => `  ${line}`),
      ...(visual.source ? [`  Source: ${visual.source}`] : []),
      "  The learner sees each place colored by its class, with the legend; names and values show on a tap.",
    ];
  }

  return [
    `  Chart: ${visual.title}`,
    ...(visual.kind === "plot" ? formatPlot(visual) : formatCategoryChart(visual)),
    ...(visual.source ? [`  Source: ${visual.source}`] : []),
    "  Only the ticks, labels and marks are visible to the learner.",
  ];
}

function formatDecision({ beat, routes }: { beat: ChapterCaseBeat; routes: string[] }): string {
  return [
    `## Decision "${beat.id}"`,
    `Reached after: ${routes.join(" | ")}`,
    ...beat.messages.map((message) => `  {{${message.from}}}: ${message.text}`),
    ...(beat.visual ? formatVisual(beat.visual) : []),
    `  Prompt: ${beat.prompt}`,
    ...beat.moves.map((move) => formatChoice(move)),
  ].join("\n");
}

function finalMeters({ path, value }: { path: CasePath; value: ChapterCase }) {
  return value.meters
    .map((meter) => `${meter.id} ${path.run.state.values[meter.id] ?? meter.start}`)
    .join(", ");
}

/**
 * Every path's own transcript repeats shared steps, which grows to 500k characters on a 120-path
 * case, so each decision and choice appears once with the routes that reach it, then every path as
 * its route.
 */
export function renderChallengeMap({ summary, value }: { summary: string[]; value: ChapterCase }): {
  pathCount: number;
  text: string;
} {
  const paths = listCasePaths(value).paths ?? [];

  const routesTo = (beatId: string) => [
    ...new Set(
      paths.flatMap((path) => {
        const index = path.choices.findIndex((choice) => choice.beat === beatId);
        return index === -1 ? [] : [formatRoute(path.choices.slice(0, index))];
      }),
    ),
  ];

  const reachable = value.beats.filter((beat) => routesTo(beat.id).length > 0);

  return {
    pathCount: paths.length,
    text: [
      "# The case",
      formatCase({ summary, value }),
      "# Decisions",
      ...reachable.map((beat) => formatDecision({ beat, routes: routesTo(beat.id) })),
      "# Endings",
      ...value.outcomes.map((outcome) => `- ${outcome.id}: ${outcome.text}`),
      "# Paths",
      ...paths.map(
        (path, index) =>
          `- Path ${index + 1}: ${formatRoute(path.choices)} → ending "${path.run.outcome.id}" (meters at the end: ${finalMeters({ path, value })})`,
      ),
    ].join("\n\n"),
  };
}
