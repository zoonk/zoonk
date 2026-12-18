import { type WrittenChallengeCase } from "@zoonk/ai/tasks/challenge/challenge-schema";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { checkDrawnVisual } from "../quality/_utils/drawn-visuals";
import { findUnboundSourceCredit } from "../quality/_utils/source-credit";
import { type DataTables } from "../quality/_utils/table-cells";
import {
  drawsWithCharacters,
  getChartProblems,
  pointsAtFigure,
} from "../quality/_utils/visual-references";
import { normalizeMapVisual } from "../quality/map-visuals";
import { type ChallengeContent } from "../steps/contract/challenge-content";
import {
  type ChallengeVisual,
  describeContentIssues,
  safeParseStepContent,
} from "../steps/contract/step-contract";
import { getChallengeEditableTexts } from "./challenge-edits";
import { listChallengePaths } from "./challenge-graph";
import { type ChallengeVariant } from "./challenge-lesson-spec";

type WrittenPanel = WrittenChallengeCase["panels"][number];
type WrittenNode = WrittenChallengeCase["nodes"][number];

function optional<TValue>(value: TValue | null): TValue | undefined {
  return value ?? undefined;
}

function toPanel(panel: WrittenPanel) {
  return {
    metrics: panel.metrics.map((metric) => ({
      label: metric.label,
      note: optional(metric.note),
      value: metric.value,
    })),
    note: optional(panel.note),
    title: optional(panel.title),
  };
}

function toChoice(choice: WrittenNode["choices"][number]) {
  return {
    id: choice.id,
    next: choice.next,
    note: { example: optional(choice.note.example), text: choice.note.text },
    quality: choice.quality,
    replies: choice.replies,
    text: choice.text,
    timeJump: choice.timeJump
      ? {
          label: choice.timeJump.label,
          panel: choice.timeJump.panel ? toPanel(choice.timeJump.panel) : undefined,
        }
      : undefined,
  };
}

function toChoices({ node, title }: { node: WrittenNode; title: string }) {
  return seededShuffle(
    node.choices.map((choice) => toChoice(choice)),
    `${title}:${node.id}`,
  );
}

function toChallengeContent(written: WrittenChallengeCase) {
  return {
    endings: written.endings,
    mission: written.mission,
    nodes: written.nodes.map((node) => ({
      choices: toChoices({ node, title: written.title }),
      id: node.id,
      messages: node.messages,
      prompt: node.prompt,
      visual: optional(node.visual),
    })),
    panels: written.panels.map((panel) => toPanel(panel)),
    setting: written.setting,
    startNodeId: written.startNodeId,
    team: written.team,
    title: written.title,
  };
}

function listPanels(written: WrittenChallengeCase): WrittenPanel[] {
  const later = written.nodes.flatMap((node) =>
    node.choices.flatMap((choice) => (choice.timeJump?.panel ? [choice.timeJump.panel] : [])),
  );

  return [...written.panels, ...later];
}

/** The player shows a metric's value as one large line, so a chart drawn in text wraps into a jumble of numbers. */
function getMultilineMetricProblems(written: WrittenChallengeCase): string[] {
  return listPanels(written).flatMap((panel) =>
    panel.metrics.flatMap((metric) =>
      /[\r\n]/u.test(`${metric.label}${metric.value}`)
        ? [
            `Panel metric "${metric.label}" runs over several lines: a metric is a short label and value, so give a chart's or table's data as separate metrics`,
          ]
        : [],
    ),
  );
}

function chartTexts(visual: ChallengeVisual): string[] {
  if (visual.kind === "map") {
    return [
      visual.title,
      ...visual.classes.flatMap((item) => [
        item.label,
        ...item.regions.map((region) => region.name),
      ]),
    ];
  }

  const names = visual.series.map(({ name }) => name);

  const labels =
    visual.kind === "plot"
      ? [
          visual.xLabel,
          visual.xUnit,
          visual.yLabel,
          visual.yUnit,
          ...visual.references.map(({ label }) => label),
          ...visual.series.flatMap(({ points }) => points.map(({ label }) => label)),
        ]
      : [visual.categoryLabel, visual.valueLabel, visual.unit, ...visual.categories];

  return [visual.title, visual.source, ...names, ...labels].filter((text) => text !== null);
}

function getWrittenVisualProblems({
  language,
  tables,
  written,
}: {
  language: string;
  tables: DataTables;
  written: WrittenChallengeCase;
}): string[] {
  const pointsAtChart = (text: string) => pointsAtFigure({ kind: "data", language, text });
  const visuals = written.nodes.flatMap(({ visual }) => (visual ? [visual] : []));

  const editableTexts = getChallengeEditableTexts(written);
  const credit = findUnboundSourceCredit({ texts: editableTexts });
  const texts = [...editableTexts, ...visuals.flatMap((visual) => chartTexts(visual))];

  const decisions = written.nodes.flatMap(({ id, choices, messages, prompt, visual }) => {
    if (visual) {
      const visualCredit = findUnboundSourceCredit({ texts: [], visual });

      return [
        ...checkDrawnVisual({ tables, visual }),
        ...getChartProblems({ language, visual }),
        ...(visualCredit ? [visualCredit] : []),
      ].map((problem) => `Decision "${id}": ${problem}`);
    }

    const decisionTexts = [
      prompt,
      ...messages.map(({ text }) => text),
      ...choices.map(({ text }) => text),
    ];

    return decisionTexts.some((text) => pointsAtChart(text))
      ? [
          `Decision "${id}" points at a chart or map but shows none: give that decision one or remove the reference.`,
        ]
      : [];
  });

  const endings = written.endings.flatMap(({ id, outcome }) =>
    pointsAtChart(outcome)
      ? [
          `Ending "${id}" points at a chart or map: name the result in words, since the ending shows neither.`,
        ]
      : [],
  );

  return [
    ...decisions,
    ...endings,
    ...(credit ? [credit] : []),
    ...(texts.some((text) => drawsWithCharacters(text))
      ? [
          "The challenge draws a chart or diagram with characters: use a decision's visual for data and keep the words plain.",
        ]
      : []),
  ];
}

const WHAT_IF_PREDICTIONS = 2;

/**
 * A "What if" asks for predictions: the time jump's panel is the answer, so every guess reveals
 * the same panel, with nothing said under it. One message sets each up, so the question and every
 * guess fit one phone screen.
 */
function getPredictionProblems(written: WrittenChallengeCase): string[] {
  return written.nodes.flatMap(({ choices, id, messages }) => {
    const reveals = new Set(choices.map(({ timeJump }) => JSON.stringify(timeJump)));
    const isSameReveal = reveals.size === 1 && choices.every(({ timeJump }) => timeJump);

    return [
      ...(isSameReveal
        ? []
        : [
            `Prediction "${id}": give every choice the same time jump with the same panel, so what's revealed never depends on the guess`,
          ]),
      ...(choices.some(({ replies }) => replies.length > 0)
        ? [`Prediction "${id}": the revealed panel is the answer, so its choices have no replies`]
        : []),
      ...(messages.length > 1
        ? [`Prediction "${id}": one message before the guess, with the change and its inputs`]
        : []),
    ];
  });
}

function normalizeShownText(text: string): string {
  return text.toLowerCase().replaceAll(/\s+/gu, " ").trim();
}

/** "2" isn't said by "12" or "1.2": a figure matches only whole. */
function saysFigure(line: string, figure: string): boolean {
  return new RegExp(`(?<!\\p{N}[.,]?)${RegExp.escape(figure)}(?![.,]?\\p{N})`, "u").test(line);
}

function getPanelsAbove({ id, written }: { id: string; written: WrittenChallengeCase }) {
  if (id === written.startNodeId) {
    return written.panels;
  }

  return written.nodes.flatMap(({ choices }) =>
    choices.flatMap(({ next, timeJump }) =>
      next === id && timeJump?.panel ? [timeJump.panel] : [],
    ),
  );
}

/**
 * A prediction is worth guessing only while its answer is off screen: not a value on the panel
 * above it (the opening one, or the one the last wait revealed) and, for a number, not in its
 * messages.
 */
function getShownAnswerProblems(written: WrittenChallengeCase): string[] {
  return written.nodes.flatMap(({ choices, id, messages }) => {
    const values = new Set(
      getPanelsAbove({ id, written }).flatMap(({ metrics }) =>
        metrics.map(({ value }) => normalizeShownText(value)),
      ),
    );

    const said = messages.map(({ text }) => normalizeShownText(text));

    return choices
      .filter(({ quality, text }) => {
        const answer = normalizeShownText(text);

        return (
          quality === "strong" &&
          (values.has(answer) ||
            (/\d/u.test(answer) && said.some((line) => saysFigure(line, answer))))
        );
      })
      .map(
        ({ text }) =>
          `Prediction "${id}": its answer "${text}" is on screen before the pick, on the panel above it or in its messages: ask what happens in a changed or later situation, and show the answer only in this prediction's own reveal`,
      );
  });
}

function getPredictionCountProblems(content: ChallengeContent): string[] {
  return listChallengePaths(content).every(({ steps }) => steps.length === WHAT_IF_PREDICTIONS)
    ? []
    : [`A "What if" asks exactly ${WHAT_IF_PREDICTIONS} predictions on every path`];
}

function normalizeChallengeMaps({
  language,
  written,
}: {
  language: string;
  written: WrittenChallengeCase;
}): WrittenChallengeCase {
  return {
    ...written,
    nodes: written.nodes.map((node) =>
      node.visual?.kind === "map"
        ? { ...node, visual: normalizeMapVisual({ language, visual: node.visual }) }
        : node,
    ),
  };
}

export function checkWrittenChallenge({
  language,
  tables,
  variant,
  written,
}: {
  language: string;
  tables: DataTables;
  variant: ChallengeVariant;
  written: WrittenChallengeCase;
}) {
  const normalized = normalizeChallengeMaps({ language, written });

  const parsed = safeParseStepContent("challenge", toChallengeContent(normalized));

  const isWhatIf = variant === "whatIf";

  const problems = [
    ...getMultilineMetricProblems(normalized),
    ...getWrittenVisualProblems({ language, tables, written: normalized }),
    ...(isWhatIf
      ? [...getPredictionProblems(normalized), ...getShownAnswerProblems(normalized)]
      : []),
  ];

  if (!parsed.success) {
    return { content: null, problems: [...describeContentIssues(parsed.error), ...problems] };
  }

  const allProblems = [...problems, ...(isWhatIf ? getPredictionCountProblems(parsed.data) : [])];

  return { content: allProblems.length === 0 ? parsed.data : null, problems: allProblems };
}
